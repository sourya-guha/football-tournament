import type { Metadata } from "next";
import { LiveMatches } from "@/components/live/live-pages";
import { LiveProvider } from "@/components/live/live-provider";
import { PageShell } from "@/components/shell";
import { headerAccount } from "@/lib/server/account";
import { getSnapshot } from "@/lib/server/snapshot";

export const metadata: Metadata = { title: "Matches", description: "Every match of the day with kickoff times and results, then the knockouts." };

export default async function MatchesPage() {
  const [account, snapshot] = await Promise.all([headerAccount(), getSnapshot()]);
  return (
    <PageShell account={account} className="pb-0!">
      <LiveProvider initial={snapshot}><LiveMatches /></LiveProvider>
    </PageShell>
  );
}
