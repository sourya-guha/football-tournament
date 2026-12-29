import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RefreshOnChange } from "@/components/live/refresh-on-change";
import { PageShell } from "@/components/shell";
import { PlayerView } from "@/components/views";
import { headerAccount } from "@/lib/server/account";
import { loadPublicTournament, pageVersion } from "@/lib/server/snapshot";

type Props = { params: Promise<{ id: string }> };

async function load({ params }: Props) {
  const { id } = await params;
  const data = await loadPublicTournament();
  const events = data.events.filter((e) => !e.voided);
  // Someone removed from a squad keeps a page only if they took part, because results still name them.
  const former = () =>
    data.removedPlayers.find((p) => p.id === id && (data.lineups.some((l) => l.playerId === id) || events.some((e) => e.playerId === id || e.relatedPlayerId === id)));
  const player = data.players.find((p) => p.id === id) ?? former();
  return player && { ...data, player, events };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const found = await load(props);
  if (!found) return { title: "Page not found" };
  const team = found.teams.find((t) => t.id === found.player.teamId);
  return { title: found.player.name, description: `${found.player.name}, number ${found.player.jerseyNo} for ${team?.name ?? "their team"}: goals, assists and minutes.` };
}

export default async function PlayerPage(props: Props) {
  const [account, found] = await Promise.all([headerAccount(), load(props)]);
  if (!found) notFound();
  const { player, teams, matches, events, lineups } = found;
  return (
    <PageShell account={account}>
      <RefreshOnChange version={await pageVersion()} />
      <PlayerView player={player} teams={teams} matches={matches} events={events} lineups={lineups} serverNow={new Date().toISOString()} />
    </PageShell>
  );
}
