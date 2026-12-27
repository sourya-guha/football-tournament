import type { Metadata } from "next";
import { PageShell } from "@/components/shell";
import { headerAccount } from "@/lib/server/account";

export const metadata: Metadata = { title: "Awards", description: "The trophies, and who won them." };

export default async function AwardsPage() {
  return <PageShell title="Awards" account={await headerAccount()}><p>The awards will be shown here.</p></PageShell>;
}
