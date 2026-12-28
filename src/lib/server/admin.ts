import "server-only";
import { z } from "zod";
import type { Role } from "@/lib/types";
import { db, rpc } from "./db";
import { AppError, attempt, type ServerResult } from "./errors";
import { teamId, uuid } from "./inputs";
import { assertRole, type AppUser } from "./roles";

type User = AppUser | null;

export interface AuditEntry {
  id: number;
  actorId: string | null;
  action: string;
  /** For example `match:3` or `event:<uuid>`. */
  target: string;
  before: unknown;
  after: unknown;
  at: string;
}

const toUser = (r: { user_id: string; email: string; display_name: string; role: Role; team_id: number | null }): AppUser => ({
  id: r.user_id, email: r.email, displayName: r.display_name, role: r.role, teamId: r.team_id,
});

export const listUsers = (user: User): Promise<ServerResult<(AppUser & { emailUnchecked: boolean })[]>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const { data, error } = await db().from("profiles").select("user_id, email, display_name, role, team_id, email_unchecked").order("email");
    if (error) throw new Error(`Could not load accounts: ${error.message}`);
    return data.map((r) => ({ ...toUser(r), emailUnchecked: r.email_unchecked }));
  });

const roleInput = z.object({
  userId: uuid,
  role: z.enum(["viewer", "captain", "admin"]),
  /** Needed for captains, ignored for everyone else. */
  teamId: teamId.nullable().default(null),
});
export const setRole = (user: User, input: z.input<typeof roleInput>): Promise<ServerResult<AppUser>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const i = roleInput.parse(input);
    return toUser(await rpc("set_role", { p_target: i.userId, p_role: i.role, p_team: i.teamId, p_actor: user.id }));
  });

const auditInput = z.object({ limit: z.int().min(1).max(500).default(100) });
/** Newest first. Never mentions a gamble before it is opened. */
export const listAudit = (user: User, input: z.input<typeof auditInput> = {}): Promise<ServerResult<AuditEntry[]>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const { data, error } = await db().from("audit_log").select("id, actor, action, target, before, after, at")
      .order("id", { ascending: false }).limit(auditInput.parse(input).limit);
    if (error) throw new Error(`Could not load the audit log: ${error.message}`);
    return data.map(({ actor, ...r }) => ({ ...r, actorId: actor }));
  });

const colourInput = z.object({ teamId, colour: z.string().regex(/^#[0-9A-Fa-f]{6}$/) });
export const setTeamColour = (user: User, input: z.input<typeof colourInput>): Promise<ServerResult> =>
  attempt(async () => {
    assertRole(user, "admin");
    const i = colourInput.parse(input);
    const { error } = await db().from("teams").update({ colour: i.colour }).eq("id", i.teamId);
    if (error) throw new Error(`Could not save the colour: ${error.message}`);
    const log = await db().from("audit_log").insert({ actor: user.id, action: "set_team_colour", target: `team:${i.teamId}`, after: { colour: i.colour } });
    if (log.error) throw new Error(`Could not write the audit log: ${log.error.message}`);
    return undefined;
  });

export const password = z.string().min(8).max(72);
const loginInput = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password,
  role: roleInput.shape.role.default("viewer"),
  teamId: teamId.nullable().default(null),
});

/** The login service keeps only a scrambled form of the password, and so must every log: never write it anywhere. */
async function notePassword(admin: AppUser, userId: string, action: "create_login" | "set_password") {
  const mark = await db().from("profiles").update({ password_by_admin_at: new Date().toISOString() }).eq("user_id", userId);
  if (mark.error) throw new Error(`Could not mark the account: ${mark.error.message}`);
  const log = await db().from("audit_log").insert({ actor: admin.id, action, target: `profile:${userId}` });
  if (log.error) throw new Error(`Could not write the audit log: ${log.error.message}`);
}

/** Makes an account that can log in at once, without any email being sent or confirmed. */
export const createLogin = (user: User, input: z.input<typeof loginInput>): Promise<ServerResult<AppUser>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const i = loginInput.parse(input);
    if (i.role === "captain" && i.teamId === null) throw new AppError("captain_needs_team");
    const { data, error } = await db().auth.admin.createUser({
      email: i.email, password: i.password, email_confirm: true, user_metadata: { full_name: i.name },
    });
    if (error?.code === "email_exists") throw new AppError("email_taken");
    if (error?.code === "weak_password") throw new AppError("weak_password");
    if (error) throw new Error(`Could not make the account: ${error.message}`);
    const { id } = data.user;
    try {
      await notePassword(user, id, "create_login");
      if (i.role === "viewer") return { id, email: i.email, displayName: i.name, role: i.role, teamId: null };
      return toUser(await rpc("set_role", { p_target: id, p_role: i.role, p_team: i.role === "captain" ? i.teamId : null, p_actor: user.id }));
    } catch (e) {
      // Nothing half made: the admin corrects the form and tries again with the same email.
      await db().auth.admin.deleteUser(id);
      throw e;
    }
  });

const passwordInput = z.object({ userId: uuid, password });
/** For someone who can't get in. Works for an account made with Google too. */
export const setPassword = (user: User, input: z.input<typeof passwordInput>): Promise<ServerResult> =>
  attempt(async () => {
    assertRole(user, "admin");
    const i = passwordInput.parse(input);
    // Marked first, so there is no moment at which the new password works and the pick still shows.
    const { data, error: missing } = await db().from("profiles").select("user_id").eq("user_id", i.userId).maybeSingle();
    if (missing) throw new Error(`Could not load the account: ${missing.message}`);
    if (!data) throw new AppError("user_not_found");
    await notePassword(user, i.userId, "set_password");
    const { error } = await db().auth.admin.updateUserById(i.userId, { password: i.password, email_confirm: true });
    if (error?.code === "weak_password") throw new AppError("weak_password");
    if (error) throw new Error(`Could not set the password: ${error.message}`);
    return undefined;
  });
