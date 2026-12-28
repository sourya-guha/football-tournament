import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/shell";
import { findTrophy } from "@/components/trophies/order";
import { TrophyView } from "@/components/trophies/trophy-view";
import { headerAccount } from "@/lib/server/account";
import { publicAwards } from "@/lib/server/awards";

type Props = { params: Promise<{ award: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = findTrophy((await params).award);
  if (!found) return { title: "Page not found" };
  const { name } = found.info;
  return { title: `${name} trophy in 3D`, description: `Turn the ${name} trophy any way you like, and see who won it.` };
}

export default async function TrophyPage({ params }: Props) {
  const found = findTrophy((await params).award);
  if (!found) notFound();
  const [account, awards] = await Promise.all([headerAccount(), publicAwards()]);
  return (
    <PageShell account={account} className="max-w-none! p-0!">
      <TrophyView {...found} initial={awards} />
    </PageShell>
  );
}
