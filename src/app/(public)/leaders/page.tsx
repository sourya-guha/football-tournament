import type { Metadata } from "next";
import { RefreshOnChange } from "@/components/live/refresh-on-change";
import { PageShell } from "@/components/shell";
import { LeadersView } from "@/components/views";
import { headerAccount } from "@/lib/server/account";
import { loadPublicTournament, pageVersion } from "@/lib/server/snapshot";
import { playerStats } from "@/lib/tournament";

export const metadata: Metadata = { title: "Leaders", description: "Top scorers, assists, saves and cards." };

export default async function LeadersPage() {
  const [account, data] = await Promise.all([headerAccount(), loadPublicTournament()]);
  const stats = playerStats(data.events, data.matches, data.lineups, new Date().getTime());
  return (
    <PageShell title="Leaders" account={account}>
      <RefreshOnChange version={await pageVersion()} />
      <LeadersView stats={stats} players={[...data.players, ...data.removedPlayers]} teams={data.teams} />
    </PageShell>
  );
}
