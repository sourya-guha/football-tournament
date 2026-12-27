import { MatchList } from "@/components/console/match-list";
import { BottomNav, SiteHeader } from "@/components/shell";
import { checkOrganizer } from "./guard";
import { loadListState } from "./load";
import { NotAllowed } from "./not-allowed";

export default async function ConsolePage() {
  const visitor = await checkOrganizer("/console");
  if (visitor.status === "not_allowed") return <NotAllowed />;
  const user = visitor.status === "ok" ? visitor.user : null;
  const initial = user && (await loadListState(user).catch(() => null));
  // Without a user the server can't be reached, and the list still has to open.
  if (!user) return <MatchList initial={null} />;
  return (
    <div className="pb-[calc(var(--spacing-bottom-nav)+env(safe-area-inset-bottom))] md:pb-0">
      <SiteHeader account={{ name: user.displayName || user.email, role: user.role, href: "/login" }} />
      <MatchList initial={initial} underMenu />
      <BottomNav role={user.role} />
    </div>
  );
}
