import type { Metadata } from "next";
import { PageShell } from "@/components/shell";
import { RulesOfTheCup } from "@/components/teams/rules-of-the-cup";
import { TeamsView } from "@/components/views";
import { headerAccount } from "@/lib/server/account";
import { getSnapshot } from "@/lib/server/snapshot";

export const metadata: Metadata = { title: "Teams", description: "The 6 teams, their posters and squads, and the rules of the cup." };

export default async function TeamsPage() {
  const [account, { teams, standings }] = await Promise.all([headerAccount(), getSnapshot()]);
  return (
    <PageShell title="Teams" account={account}>
      <TeamsView teams={teams} standings={standings} />
      <RulesOfTheCup />
    </PageShell>
  );
}
