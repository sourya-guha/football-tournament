import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/shell";
import { TeamView } from "@/components/views";
import { headerAccount } from "@/lib/server/account";
import { parseSmallId } from "@/lib/server/match-detail";
import { getSnapshot, loadPublicTournament } from "@/lib/server/snapshot";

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
  const [account, team] = await Promise.all([headerAccount(), findTeam(props)]);
  if (!team) notFound();
  const [snapshot, { players }] = await Promise.all([getSnapshot(), loadPublicTournament()]);
  return <PageShell account={account}><TeamView team={team} players={players} data={snapshot} /></PageShell>;
}
