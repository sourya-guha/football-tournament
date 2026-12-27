import { PageShell } from "@/components/shell";
import { EmptyState } from "@/components/ui";

export function NotAllowed() {
  return (
    <PageShell title="Match console">
      <EmptyState title="This page is for organizers">Ask the admin to make your account an organizer, then load this page again.</EmptyState>
    </PageShell>
  );
}
