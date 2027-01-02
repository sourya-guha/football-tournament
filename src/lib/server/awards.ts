import "server-only";
import { z } from "zod";
import { canShare } from "@/components/awards/kinds";
import type { AwardChoice, Candidate, PickedAward, PublicAwards } from "@/components/awards/types";
import { matchLabel } from "@/components/ui/labels";
import { sidesOf } from "@/components/views/helpers";
import { awardFigures, rankForAward, type PlayerAward } from "@/lib/tournament";
import type { Award } from "@/lib/types";
import { loadTournament, type TournamentData } from "./data";
import { db, rpc } from "./db";
import { AppError, attempt, type ServerResult } from "./errors";
import { instant, matchId, uuid } from "./inputs";
import { assertRole, type AppUser } from "./roles";
import { buildSnapshot, loadPublicTournament } from "./snapshot";

type User = AppUser | null;

const kind = z.enum(["winner", "runner-up", "mvp", "golden-boot", "golden-glove", "playmaker", "defender", "motm"]);
const isTeamAward = (k: Award["kind"]) => k === "winner" || k === "runner-up";

interface AwardRow {
  id: string; kind: Award["kind"]; match_id: number | null; team_id: number | null; player_id: string | null; player2_id: string | null;
  note: string | null; announced_at: string | null; updated_at: string;
}

const table = () => db().from("awards").select("id, kind, match_id, team_id, player_id, player2_id, note, announced_at, updated_at");
async function rows(query: PromiseLike<{ data: AwardRow[] | null; error: { message: string } | null }>): Promise<AwardRow[]> {
  const { data, error } = await query;
  if (error) throw new Error(`Could not load awards: ${error.message}`);
  return data ?? [];
}

/** People who left the squad keep their awards. */
function namer(data: TournamentData) {
  const players = new Map([...data.removedPlayers, ...data.players].map((p) => [p.id, p]));
  const teams = new Map(data.teams.map((t) => [t.id, t.name]));
  return (row: AwardRow) => {
    const one = (playerId: string) => {
      const player = players.get(playerId);
      return { name: player?.name ?? "Unknown", team: teams.get(player?.teamId ?? 0) ?? null };
    };
    if (!row.player_id) return { winner: teams.get(row.team_id ?? 0) ?? "Unknown", team: null };
    const first = one(row.player_id);
    if (!row.player2_id) return { winner: first.name, team: first.team };
    const shared = [first, one(row.player2_id)];
    return { winner: shared.map((p) => p.name).join(" and "), team: null, shared };
  };
}

/** What everyone may see. Awards that aren't announced never leave the database here. */
export async function publicAwards(): Promise<PublicAwards> {
  const madeAt = new Date();
  const [announced, shared] = await Promise.all([rows(table().not("announced_at", "is", null)), loadPublicTournament()]);
  // The shared copy may be a second old, and so not have a player who was added just before winning.
  const known = new Set([...shared.players, ...shared.removedPlayers].map((p) => p.id));
  const data = announced.flatMap((a) => [a.player_id, a.player2_id]).every((id) => id === null || known.has(id)) ? shared : await loadTournament();
  const nameOf = namer(data);
  const { matches, scores, teams } = buildSnapshot(data, madeAt.getTime());
  return {
    madeAt: madeAt.toISOString(),
    awards: announced.map((row) => {
      const { winner, team, shared: both } = nameOf(row);
      return {
        id: ["award", row.kind, row.match_id, row.team_id ?? row.player_id, row.player2_id, row.announced_at].filter((v) => v !== null).join("/"),
        kind: row.kind, matchId: row.match_id, winner, detail: row.note ?? team, ...(both && { shared: both }),
      };
    }),
    matches: matches.map((m) => {
      const { home, away, homePlaceholder, awayPlaceholder } = sidesOf(m, { matches, scores, teams });
      const s = scores[m.id];
      const kicks = s && s.shootoutHome + s.shootoutAway > 0 ? ` (${s.shootoutHome}\u2013${s.shootoutAway} pens)` : "";
      return {
        id: m.id, label: matchLabel(m), finished: m.status === "finished",
        teams: `${home?.name ?? homePlaceholder} v ${away?.name ?? awayPlaceholder}`,
        score: m.status === "finished" && s ? `${s.home}\u2013${s.away}${kicks}` : null,
      };
    }),
  };
}

const toPicked = (row: AwardRow, nameOf: ReturnType<typeof namer>): PickedAward => ({
  id: row.id, kind: row.kind, matchId: row.match_id, winnerId: String(row.team_id ?? row.player_id), secondId: row.player2_id,
  winner: nameOf(row).winner,
  note: row.note, announced: row.announced_at !== null, seen: row.updated_at,
});

/** Every award chosen so far, private ones too. */
export const adminAwards = (user: User): Promise<ServerResult<PickedAward[]>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const [all, data] = await Promise.all([rows(table()), loadTournament()]);
    const nameOf = namer(data);
    return all.map((row) => toPicked(row, nameOf));
  });

const POSITIONS = { GK: "goalkeeper", DEF: "defender", MID: "midfielder", FWD: "forward" };

const target = { kind, matchId: matchId.nullable().default(null) };
const onlyMotmHasMatch = (i: { kind: Award["kind"]; matchId: number | null }) => (i.kind === "motm") === (i.matchId !== null);
const choiceInput = z.object(target).refine(onlyMotmHasMatch);

/** Who holds an award now, and everyone who may get it, best first by the usual standard for that award. The admin decides. */
export const awardChoice = (user: User, input: z.input<typeof choiceInput>): Promise<ServerResult<AwardChoice>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const i = choiceInput.parse(input);
    const query = table().eq("kind", i.kind);
    const [found, data] = await Promise.all([rows(i.matchId === null ? query : query.eq("match_id", i.matchId)), loadTournament()]);
    const award = found[0] ? toPicked(found[0], namer(data)) : null;
    if (isTeamAward(i.kind)) {
      return { award, candidates: data.teams.map((t) => ({ id: String(t.id), name: t.name, detail: `Captain: ${t.captainName}`, stats: null, rank: null })) };
    }

    const matches = i.matchId === null ? data.matches : data.matches.filter((m) => m.id === i.matchId);
    const match = i.matchId === null ? null : matches[0];
    if (match && match.status !== "finished") throw new AppError("match_not_finished");
    const everyone = [...data.players, ...data.removedPlayers.filter((p) => p.id === award?.winnerId || p.id === award?.secondId)];
    const figures = awardFigures(everyone, matches, data.lineups, data.events, Date.now());
    const places = new Map(rankForAward(i.kind as PlayerAward, figures.values()).map((r) => [r.playerId, r.rank]));
    const teams = new Map(data.teams.map((t) => [t.id, t.name]));
    const candidates = everyone
      .filter((p) => !match || p.teamId === match.homeTeamId || p.teamId === match.awayTeamId)
      .map((p): Candidate => ({
        id: p.id, name: p.name, detail: `#${p.jerseyNo}, ${teams.get(p.teamId)}, ${POSITIONS[p.position]}`,
        stats: figures.get(p.id) ?? null, rank: places.get(p.id) ?? null,
      }))
      // The rest stay in squad order, below everyone who has a place.
      .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || 0);
    return { award, candidates };
  });

const seen = instant.nullable();
const saveInput = z.object({
  ...target, winnerId: z.string(), secondId: uuid.nullable().default(null), note: z.string().trim().max(120).default(""), announce: z.boolean(), seen,
}).refine(onlyMotmHasMatch).refine((i) => i.secondId === null || (canShare(i.kind) && i.secondId !== i.winnerId));
/** Chooses, announces or corrects. Fails with `award_changed` if another admin changed it since `seen`. */
export const saveAward = (user: User, input: z.input<typeof saveInput>): Promise<ServerResult> =>
  attempt(async () => {
    assertRole(user, "admin");
    const i = saveInput.parse(input);
    const team = isTeamAward(i.kind);
    await rpc("save_award", {
      p_kind: i.kind, p_match: i.matchId, p_note: i.note, p_announce: i.announce, p_seen: i.seen, p_actor: user.id,
      p_team: team ? z.coerce.number().int().min(1).max(6).parse(i.winnerId) : null, p_player: team ? null : uuid.parse(i.winnerId),
      p_player2: i.secondId,
    });
    return undefined;
  });

const withdrawInput = z.object({ id: uuid, seen: instant });
/** Everyone sees "To be announced" again. Admins still see who was chosen. */
export const withdrawAward = (user: User, input: z.input<typeof withdrawInput>): Promise<ServerResult> =>
  attempt(async () => {
    assertRole(user, "admin");
    const i = withdrawInput.parse(input);
    await rpc("withdraw_award", { p_award: i.id, p_seen: i.seen, p_actor: user.id });
    return undefined;
  });
