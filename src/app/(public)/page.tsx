import { LiveHome } from "@/components/live/live-pages";
import { LiveProvider } from "@/components/live/live-provider";
import { PageShell } from "@/components/shell";
import { chooseHomeState } from "@/components/views";
import { headerAccount } from "@/lib/server/account";
import { getSnapshot, loadPublicTournament } from "@/lib/server/snapshot";

export default async function HomePage() {
  const [account, snapshot, { players }] = await Promise.all([headerAccount(), getSnapshot(), loadPublicTournament()]);
  const state = chooseHomeState(snapshot, Date.parse(snapshot.serverNow));
  const championId = state.kind === "finished" ? state.championId : null;
  return (
    <PageShell account={account}>
      <LiveProvider initial={snapshot}>
        <LiveHome championSquad={players.filter((p) => p.teamId === championId)} />
      </LiveProvider>
      <p className="mt-16 text-sm text-dust">We count visits, without names, to see how many people are watching.</p>
    </PageShell>
  );
}
