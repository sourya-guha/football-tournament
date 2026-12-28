import { Film, PictureStrip, TrophyRow } from "@/components/home";
import { LiveHome } from "@/components/live/live-pages";
import { LiveProvider } from "@/components/live/live-provider";
import { PageShell } from "@/components/shell";
import { chooseHomeState } from "@/components/views";
import { headerAccount } from "@/lib/server/account";
import { publicAwards } from "@/lib/server/awards";
import { galleryPreview } from "@/lib/server/gallery";
import { getSnapshot, loadPublicTournament } from "@/lib/server/snapshot";

export default async function HomePage() {
  const [account, snapshot, { players }, awards, pictures] = await Promise.all([
    headerAccount(), getSnapshot(), loadPublicTournament(),
    // The score must show even if the awards can't be read. The browser asks for them again later.
    publicAwards().catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : "Could not load the awards");
      return { madeAt: "", awards: [], matches: [] };
    }),
    galleryPreview().catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : "Could not load the gallery");
      return [];
    }),
  ]);
  const state = chooseHomeState(snapshot, Date.parse(snapshot.serverNow));
  const championId = state.kind === "finished" ? state.championId : null;
  return (
    <PageShell account={account}>
      <LiveProvider initial={snapshot}>
        <LiveHome championSquad={players.filter((p) => p.teamId === championId)} />
        <Film />
        <TrophyRow initial={awards} />
        <PictureStrip photos={pictures} />
      </LiveProvider>
      <p className="mt-6 text-sm text-muted">We count visits, without names, to see how many people are watching.</p>
    </PageShell>
  );
}
