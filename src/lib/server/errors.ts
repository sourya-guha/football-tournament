import "server-only";
import { ZodError } from "zod";

/** One sentence per code raised by the functions in supabase/migrations. */
const MESSAGES = {
  not_signed_in: "Please log in first.",
  not_allowed: "Your account can't do that.",
  request_id_conflict: "That request was already used for something else.",
  invalid_input: "Something in that form isn't right. Check it and try again.",
  server_error: "Something went wrong on our side. Try again.",
  // Matches
  match_not_found: "That match doesn't exist.",
  stale_version: "Another laptop changed this match first. Check the latest state and try again.",
  match_not_scheduled: "This match has already started.",
  match_not_started: "That part of the match hasn't started yet.",
  match_not_first_half: "The first half isn't being played.",
  match_not_half_time: "This is only possible at half time.",
  match_not_second_half: "The second half isn't being played.",
  match_not_golden: "A Golden Period is only for a knockout that is level at full time.",
  match_not_penalties: "This match isn't on penalties.",
  match_finished: "This match has finished.",
  half_not_in_play: "Add stoppage time while that half is being played.",
  another_match_live: "Another match is still being played. Finish it first.",
  teams_unknown: "The teams for this match aren't known yet.",
  team_not_in_match: "That team isn't playing in this match.",
  lineup_incomplete: "Each team needs 6 starters, including one goalkeeper.",
  invalid_lineup: "Pick at most 6 starters, with the goalkeeper among them.",
  gamble_missing: "A team hasn't placed its gamble and this is its last chance. Starting now costs it 1 point.",
  no_winner: "This knockout match has no winner yet.",
  later_match_started: "A later match that depends on this result has already started.",
  nothing_to_undo: "This match hasn't started, so there is nothing to undo.",
  group_stage_unfinished: "Finish all 9 group matches first.",
  invalid_order: "List each team once, best first.",
  toss_needed: "Some teams are still level. Record a coin toss for them first.",
  no_such_tie: "The table changed, so that coin toss is no longer needed.",
  // Events
  invalid_event: "That event is missing something. Check the player and time.",
  event_not_found: "That event doesn't exist.",
  event_voided: "That event was undone. Restore it before editing.",
  event_id_conflict: "That event belongs to another match.",
  player_not_in_team: "That player isn't in this team, or is picked twice.",
  // Gambles
  gamble_locked: "This match has started, so your gamble is locked.",
  gamble_used: "You've already used your gamble.",
  gamble_final: "The first match has kicked off, so gambles are locked.",
  not_group_match: "Gambles are only for group matches.",
  gamble_not_found: "There is no gamble to open for this match.",
  // Awards
  award_changed: "Another admin changed this award first. Check who is chosen now and try again.",
  match_not_finished: "Man of the Match is chosen after full time.",
  player_not_in_match: "That player isn't in either team of this match.",
  // Gallery
  picture_not_found: "That picture isn't in the gallery any more.",
  // Squads and accounts
  squad_locked: "Squads locked when the first match kicked off. Ask an admin to make changes.",
  player_not_found: "That player doesn't exist.",
  jersey_taken: "Another player in this team already wears that number.",
  photo_type: "Use a JPEG, PNG or WebP photo.",
  photo_size: "Use a photo smaller than 2 MB.",
  user_not_found: "That account doesn't exist.",
  captain_needs_team: "Choose a team for this captain.",
  team_has_captain: "That team already has a captain. Change that account first.",
  mail_off: "This site can't send mails yet. Continue with Google, or ask an admin of the cup.",
  mail_failed: "The mail could not be sent. Try again in a few minutes.",
  mail_too_often: "Several mails have already been asked for with this email. Look in your inbox and spam folder, or try again in an hour.",
  mail_busy: "Too many mails have been asked for just now. Try again later, or continue with Google.",
  link_expired: "That link has expired or was already used. Ask for a new one.",
  weak_password: "Use at least 8 characters.",
  backup_not_found: "That backup doesn't exist.",
  last_admin: "Make someone else an admin first, or nobody could manage accounts.",
} as const;

export type ErrorCode = keyof typeof MESSAGES;

export class AppError extends Error {
  constructor(readonly code: ErrorCode, readonly teamIds?: number[]) {
    super(code);
    this.name = "AppError";
  }

  static fromDatabase(error: { code?: string; message: string; details?: string | null }): Error {
    if (error.code === "P0001" && error.message in MESSAGES) {
      const code = error.message as ErrorCode;
      const teams = code === "gamble_missing" || code === "lineup_incomplete" ? error.details : null;
      return new AppError(code, teams ? teams.split(",").map(Number) : undefined);
    }
    // `details` can quote row values, so it is left out.
    return new Error(`Database error ${error.code ?? ""}: ${error.message}`);
  }
}

export class AuthError extends AppError {
  constructor(code: "not_signed_in" | "not_allowed") {
    super(code);
    this.name = "AuthError";
  }
}

export const friendlyMessage = (code: ErrorCode): string => MESSAGES[code];

/**
 * An ActionResult that also says which error it was. The console needs that: `gamble_missing` asks for
 * confirmation (teamIds says whose), and the offline queue keeps refused events but retries `server_error`.
 */
export type ServerResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; code: ErrorCode; teamIds?: number[] };

export async function attempt<T>(work: () => Promise<T>): Promise<ServerResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (e) {
    let code: ErrorCode = "server_error";
    let teamIds: number[] | undefined;
    if (e instanceof AppError) ({ code, teamIds } = e);
    else if (e instanceof ZodError) code = "invalid_input";
    else console.error(e instanceof Error ? e.message : "Unknown server error");
    return { ok: false, error: MESSAGES[code], code, ...(teamIds && { teamIds }) };
  }
}
