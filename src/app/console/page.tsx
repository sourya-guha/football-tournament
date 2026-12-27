import { MatchList } from "@/components/console/match-list";
import { checkOrganizer } from "./guard";
import { loadListState } from "./load";
import { NotAllowed } from "./not-allowed";

export default async function ConsolePage() {
  const visitor = await checkOrganizer("/console");
  if (visitor.status === "not_allowed") return <NotAllowed />;
  const user = visitor.status === "ok" ? visitor.user : null;
  const initial = user && (await loadListState(user).catch(() => null));
  return <MatchList initial={initial} userName={user && (user.displayName || user.email)} />;
}
