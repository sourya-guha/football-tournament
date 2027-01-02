import { awardInfo } from "@/components/awards/kinds";
import { eventText } from "@/components/console/words";
import { matchLabel } from "@/components/ui/labels";
import type { AuditEntry } from "@/lib/server/admin";
import type { AwardKind, EventType, Match, Player, Team } from "@/lib/types";

export interface Names {
  teams: Team[];
  matches: Match[];
  /** Removed ones too, because old lines still name them. */
  players: Player[];
  /** Account id to the person's name. */
  people: Map<string, string>;
}

/** A database row as the log keeps it. */
type Row = Record<string, unknown>;
const row = (v: unknown): Row => (v !== null && typeof v === "object" ? (v as Row) : {});
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const minutes = (v: unknown) => `${Number(v ?? 0)} min`;
const pictures = (n: number) => `${n} ${n === 1 ? "picture" : "pictures"}`;

/** One line of the change log in plain words. Anything it doesn't know keeps its action's name, so no line is lost. */
export function logSentence({ action, target, before, after }: Pick<AuditEntry, "action" | "target" | "before" | "after">, names: Names): string {
  const [kind = "", id = ""] = target.split(":");
  const was = row(before);
  const now = row(after);

  const team = (teamId: unknown) => names.teams.find((t) => t.id === Number(teamId))?.name ?? "a team";
  const player = (playerId: unknown) => names.players.find((p) => p.id === playerId) ?? null;
  const match = (matchId: unknown) => {
    const m = names.matches.find((x) => x.id === Number(matchId));
    return !m ? `Match ${String(matchId)}` : m.stage === "final" || m.stage === "eliminator" ? `the ${matchLabel(m)}` : matchLabel(m);
  };
  const event = (e: Row) => {
    const what = eventText(
      { type: e.type as EventType, playerId: (e.player_id as string | null) ?? null, relatedPlayerId: (e.related_player_id as string | null) ?? null }, player);
    return `${lower(what)}, ${team(e.team_id)}`;
  };
  const award = () => {
    return kind === "match" ? `Man of the Match in ${match(id)}` : `the ${awardInfo(id as AwardKind)?.name ?? id} award`;
  };
  const winner = (a: Row) =>
    a.player_id ? [a.player_id, a.player2_id].filter(Boolean).map((p) => player(p)?.name ?? "a player").join(" and ") : team(a.team_id);
  const caption = (p: Row) => (text(p.caption) ? `"${text(p.caption)}"` : "without a caption");
  const order = (ids: unknown) => (Array.isArray(ids) ? ids.map(team).join(", ") : "");
  const squadPlayer = (p: Row) => `#${String(p.jersey_no)} ${text(p.name)}`;

  switch (action) {
    case "choose_award": return `Chose ${winner(now)} for ${award()}, not announced yet`;
    case "announce_award": return `Announced ${award()}: ${winner(now)}`;
    case "correct_award":
      return winner(was) === winner(now) ? `Corrected the line under ${winner(now)} for ${award()}` : `Corrected ${award()} from ${winner(was)} to ${winner(now)}`;
    case "withdraw_award": return `Withdrew ${award()} from ${winner(was)}. It is "To be announced" again`;

    case "add_picture": return `Added a picture to the gallery, ${caption(now)}`;
    case "edit_caption":
      return text(now.caption) ? `Changed a picture's caption from ${text(was.caption) ? caption(was) : "nothing"} to ${caption(now)}` : `Removed a picture's caption, ${caption(was)}`;
    case "delete_picture": return `Deleted a picture from the gallery, ${caption(was)}`;
    case "hide_poster": return `Hid the poster of ${team(id)}`;
    case "show_poster": return `Showed the poster of ${team(id)} again`;

    case "restore_backup": {
      const missing = Array.isArray(now.missing_pictures) ? now.missing_pictures.length : 0;
      return `Restored the whole site from a backup${missing ? `. ${pictures(missing)} could not be brought back` : ""}`;
    }
    case "save_backup": return "Saved a full backup";
    case "auto_backup": return "The site saved a backup by itself";
    case "create_login": return `Made a login for ${names.people.get(id) ?? "someone"}`;
    case "reset_password": return `${names.people.get(id) ?? "Someone"} chose a new password with a mailed link`;
    case "set_password": return `Set a new password for ${names.people.get(id) ?? "someone"}`;

    case "start_match": return `Started ${match(id)}`;
    case "end_first_half": return `Called half time in ${match(id)}`;
    case "start_second_half": return `Started the second half of ${match(id)}`;
    case "end_second_half": return `Called full time in ${match(id)}`;
    case "start_golden": return `Started the Golden Period of ${match(id)}`;
    case "end_golden": return `Ended the Golden Period of ${match(id)}`;
    case "finish_shootout": return `Ended the penalties in ${match(id)}`;
    case "undo_match_state": return `Took ${match(id)} back one step`;
    case "set_walkover": return `Gave ${match(id)} to ${team(now.walkover_winner_id)} as a walkover`;
    case "set_stoppage": {
      const second = was.h2_stoppage_s !== now.h2_stoppage_s;
      return `Set stoppage in the ${second ? "second" : "first"} half of ${match(id)} to ${minutes(Number(now[second ? "h2_stoppage_s" : "h1_stoppage_s"] ?? 0) / 60)}`;
    }
    case "set_delay": return `Set the delay of ${match(id)} to ${minutes(now.delay_min)}`;
    case "set_break": return `Set the ${lower(text(now.break_label) || "break")} before ${match(id)} to ${minutes(now.break_before_min)}`;
    case "set_half_length": return `Set each half of ${match(id)} to ${minutes(Number(now.half_length_s ?? 0) / 60)}`;
    case "set_lineup": return `Set the line-up of ${team(now.team_id)} for ${match(id)}`;

    case "record_event": return `Recorded in ${match(now.match_id)}: ${event(now)}`;
    case "edit_event": return `Edited in ${match(now.match_id)}: ${event(was)}. Now ${event(now)}`;
    case "void_event": return `Undid in ${match(now.match_id)}: ${event(now)}`;
    case "restore_event": return `Restored in ${match(now.match_id)}: ${event(now)}`;

    // Written only when a gamble has been opened, so this gives nothing away.
    case "open_gamble": return `Opened the gamble of ${team(now.team_id)} on ${match(id)}: a ${text(now.pick)}`;

    case "save_player": return before === null ? `Added ${squadPlayer(now)} to ${team(now.team_id)}` : `Changed ${squadPlayer(now)} in ${team(now.team_id)}`;
    case "set_player_photo": return `${now.photo_path ? "Added a photo of" : "Removed the photo of"} ${squadPlayer(now)}, ${team(now.team_id)}`;
    case "remove_player": return `Removed ${squadPlayer(was)} from ${team(was.team_id)}`;

    case "set_role": {
      const who = names.people.get(id) ?? "someone";
      return `Made ${who} ${now.role === "captain" ? `captain of ${team(now.team_id)}` : now.role === "admin" ? "an admin" : "a viewer"}`;
    }
    case "set_team_colour": return `Set team colour of ${team(id)} to ${text(now.colour)}`;
    case "record_toss": return `Recorded a coin toss, best first: ${order(now.winning_order)}`;
    case "confirm_bracket": return `Confirmed the final table for the knockouts: ${order(now.order)}`;
    default: {
      const words = action.replaceAll("_", " ");
      return words.charAt(0).toUpperCase() + words.slice(1);
    }
  }
}
