import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RefreshOnChange } from "@/components/live/refresh-on-change";
import { PageShell } from "@/components/shell";
import { PosterSwitch } from "@/components/teams/poster-switch";
import { TeamView } from "@/components/views";
import { headerAccount } from "@/lib/server/account";
import { parseSmallId } from "@/lib/server/match-detail";
import { posterHiddenNow } from "@/lib/server/posters";
import { getSnapshot, loadPublicTournament, pageVersion } from "@/lib/server/snapshot";

type Props = { params: Promise<{ id: string }> };

async function findTeam({ params }: Props) {
  const id = parseSmallId((await params).id);
  return id === null ? undefined : (await loadPublicTournament()).teams.find((t) => t.id === id);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const team = await findTeam(props);
  return team ? { title: team.name, description: `${team.name}, captained by ${team.captainName}: squad, results and form.` } : { title: "Page not found" };
}

export default async function TeamPage(props: Props) {
  const [account, found] = await Promise.all([headerAccount(), findTeam(props)]);
  if (!found) notFound();
  const admin = account?.role === "admin";
  const [snapshot, { players }, posterHidden] = await Promise.all([
    getSnapshot(), loadPublicTournament(), admin ? posterHiddenNow(found.id) : found.posterHidden,
  ]);
  const team = { ...found, posterHidden };
  return (
    <PageShell account={account}>
      <RefreshOnChange version={await pageVersion()} />
      <TeamView
        team={team} players={players} data={snapshot}
        posterControl={admin && <PosterSwitch teamId={team.id} teamName={team.name} hidden={posterHidden} />}
      />
    </PageShell>
  );
}
