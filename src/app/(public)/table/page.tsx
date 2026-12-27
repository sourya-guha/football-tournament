import type { Metadata } from "next";
import { LiveTable } from "@/components/live/live-pages";
import { LiveProvider } from "@/components/live/live-provider";
import { PageShell } from "@/components/shell";
import { headerAccount } from "@/lib/server/account";
import { getSnapshot } from "@/lib/server/snapshot";

export const metadata: Metadata = { title: "Table", description: "Points, goal difference and gambles for all 6 teams." };

export default async function TablePage() {
  const [account, snapshot] = await Promise.all([headerAccount(), getSnapshot()]);
  return (
    <PageShell title="Table" account={account}>
      <LiveProvider initial={snapshot}><LiveTable /></LiveProvider>
    </PageShell>
  );
}
