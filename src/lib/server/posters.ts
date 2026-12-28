import "server-only";
import { z } from "zod";
import { db, rpc } from "./db";
import { attempt, type ServerResult } from "./errors";
import { teamId } from "./inputs";
import { assertRole, type AppUser } from "./roles";

const input = z.object({ teamId, hidden: z.boolean() });

/** Takes a team's poster off the site, or puts it back. */
export const setPosterHidden = (user: AppUser | null, raw: z.input<typeof input>): Promise<ServerResult> =>
  attempt(async () => {
    assertRole(user, "admin");
    const i = input.parse(raw);
    await rpc("set_poster_hidden", { p_team: i.teamId, p_hidden: i.hidden, p_actor: user.id });
    return undefined;
  });

/** Straight from the database: the shared copy may be a second old, and an admin must see their own change at once. */
export async function posterHiddenNow(id: number): Promise<boolean> {
  const { data, error } = await db().from("teams").select("poster_hidden").eq("id", id).single();
  if (error) throw new Error(`Could not load the poster setting: ${error.message}`);
  return data.poster_hidden;
}
