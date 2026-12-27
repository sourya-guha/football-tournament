import type { Metadata } from "next";
import { AwardsView } from "@/components/awards/awards-view";
import { PageShell } from "@/components/shell";
import { headerAccount } from "@/lib/server/account";
import { getUser } from "@/lib/server/auth";
import { adminAwards, publicAwards } from "@/lib/server/awards";

export const metadata: Metadata = { title: "Awards", description: "The trophies, and who won them." };

export default async function AwardsPage() {
  const [account, awards] = await Promise.all([headerAccount(), publicAwards()]);
  // Private choices are only looked up for an admin, so nobody else's page can hold them.
  const picked = account?.role === "admin" ? await adminAwards(await getUser()) : null;
  return (
    <PageShell account={account} className="max-w-none! bg-white px-0! pt-0!">
      <AwardsView initial={awards} picked={picked?.ok ? picked.data : null} />
    </PageShell>
  );
}
