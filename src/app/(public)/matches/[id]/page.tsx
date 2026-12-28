import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LiveMatch } from "@/components/live/live-pages";
import { LiveProvider } from "@/components/live/live-provider";
import { PageShell } from "@/components/shell";
import { matchLabel } from "@/components/ui";
import { MATCH_TABS, MatchAwards, sidesOf } from "@/components/views";
import { headerAccount } from "@/lib/server/account";
import { publicAwards } from "@/lib/server/awards";
import { buildMatchDetail, parseSmallId } from "@/lib/server/match-detail";
import { buildSnapshot, loadPublicTournament } from "@/lib/server/snapshot";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string | string[] }> };

async function load({ params }: Pick<Props, "params">) {
  const id = parseSmallId((await params).id);
  if (id === null) return null;
  const data = await loadPublicTournament();
  const now = new Date().getTime();
  const detail = buildMatchDetail(data, id, now);
  return detail && { detail, snapshot: buildSnapshot(data, now) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const loaded = await load(props);
  if (!loaded) return { title: "Page not found" };
  const match = loaded.snapshot.matches.find((m) => m.id === loaded.detail.matchId)!;
  const { home, away } = sidesOf(match, loaded.snapshot);
  const label = matchLabel(match);
  return {
    title: home && away ? `${home.name} v ${away.name}` : label,
    description: `${label} at the Boots & Brotherhood Cup: score, line-ups, stats and events.`,
  };
}

export default async function MatchPage(props: Props) {
  const [account, loaded, { tab }, awards] = await Promise.all([
    headerAccount(), load(props), props.searchParams,
    // The match must show even if the awards can't be read. The browser asks for them again later.
    publicAwards().catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : "Could not load the awards");
      return { madeAt: "", awards: [], matches: [] };
    }),
  ]);
  if (!loaded) notFound();
  return (
    <PageShell account={account}>
      <LiveProvider initial={loaded.snapshot}>
        <MatchAwards initial={awards}><LiveMatch initial={loaded.detail} tab={MATCH_TABS.find((t) => t === tab)} /></MatchAwards>
      </LiveProvider>
    </PageShell>
  );
}
