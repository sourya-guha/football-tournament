import type { Metadata } from "next";
import { PeoplePanel } from "@/components/auth/admin-panels";
import { PageShell } from "@/components/shell";
import { StatusMessage } from "@/components/ui";
import { listUsers } from "@/lib/server/admin";
import { loadTournament } from "@/lib/server/data";
import { requireAdmin } from "./guard";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage() {
  const { user, account } = await requireAdmin("/admin");
  const [people, { teams }] = await Promise.all([listUsers(user), loadTournament()]);
  return (
    <PageShell title="People" account={account}>
      {people.ok ? <PeoplePanel teams={teams} people={people.data} /> : <StatusMessage tone="error">{people.error}</StatusMessage>}
    </PageShell>
  );
}
