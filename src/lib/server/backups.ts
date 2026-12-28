import "server-only";
import { z } from "zod";
import { db } from "./db";
import { AppError, attempt, type ServerResult } from "./errors";
import { collectBackup } from "./knockouts";
import { assertRole, type AppUser } from "./roles";

type User = AppUser | null;

export interface SavedBackup { name: string; at: string; bytes: number }

const bucket = () => db().storage.from("backups");

/** The newest finish that no automatic backup holds yet, or null. */
async function newestMissing(): Promise<{ id: number } | null> {
  const [match, backup] = await Promise.all([
    db().from("matches").select("id, finished_at").eq("status", "finished").order("finished_at", { ascending: false }).limit(1).maybeSingle(),
    db().from("audit_log").select("after").eq("action", "auto_backup").order("id", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const error = match.error ?? backup.error;
  if (error) throw new Error(error.message);
  if (!match.data) return null;
  // Compared as the database wrote it: a match finished again after an undo has a new time.
  return backup.data?.after?.finished_at === match.data.finished_at ? null : { id: match.data.id };
}

/**
 * Keeps a full copy of the tournament in private storage after every match. Runs after an answer has been sent, and
 * never throws: a failed copy must not disturb a match, and the next Start Match or whistle tries again.
 */
export async function backUpIfDue(): Promise<void> {
  try {
    const due = await newestMissing();
    if (!due) return;
    const backup = await collectBackup();
    const finishedAt = (backup.matches as { id: number; finished_at: string | null }[]).find((m) => m.id === due.id)?.finished_at;
    if (!finishedAt) return; // undone in the meantime
    const name = `after-match-${String(due.id).padStart(2, "0")}-${String(backup.madeAt).slice(0, 19).replace(/:/g, "-")}.json`;
    const { error } = await bucket().upload(name, JSON.stringify(backup), { contentType: "application/json", upsert: true });
    if (error) throw new Error(error.message);
    const note = await db().from("audit_log").insert({ action: "auto_backup", target: "tournament", after: { name, finished_at: finishedAt } });
    if (note.error) throw new Error(note.error.message);
  } catch (e) {
    console.error(`The automatic backup failed: ${e instanceof Error ? e.message : "unknown reason"}`);
  }
}

/** Newest first. */
export const listBackups = (user: User): Promise<ServerResult<SavedBackup[]>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const { data, error } = await bucket().list("", { limit: 100, sortBy: { column: "created_at", order: "desc" } });
    if (error) throw new Error(`Could not list the backups: ${error.message}`);
    return data.filter((f) => f.name.endsWith(".json")).map((f) => ({ name: f.name, at: f.created_at!, bytes: Number(f.metadata?.size ?? 0) }));
  });

const nameInput = z.string().regex(/^after-match-[\dT-]+\.json$/);
export const readBackup = (user: User, name: string): Promise<ServerResult<string>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const { data, error } = await bucket().download(nameInput.parse(name));
    if (error) throw new AppError("backup_not_found");
    return data.text();
  });
