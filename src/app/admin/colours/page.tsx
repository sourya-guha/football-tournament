import type { Metadata } from "next";
import { ColoursPanel } from "@/components/auth/admin-panels";
import { PageShell } from "@/components/shell";
import { loadTournament } from "@/lib/server/data";
import { requireAdmin } from "../guard";

export const metadata: Metadata = { title: "Team colours" };

export default async function ColoursPage() {
  const { account } = await requireAdmin("/admin/colours");
  const { teams } = await loadTournament();
  return <PageShell title="Team colours" account={account}><ColoursPanel teams={teams} /></PageShell>;
}
