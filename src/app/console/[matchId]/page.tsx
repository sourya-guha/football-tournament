import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MatchConsole } from "@/components/console/match-console";
import { matchId } from "@/lib/server/inputs";
import { checkOrganizer } from "../guard";
import { loadConsoleState } from "../load";
import { NotAllowed } from "../not-allowed";

type Props = { params: Promise<{ matchId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Match ${(await params).matchId} console` };
}

export default async function MatchConsolePage({ params }: Props) {
  const id = matchId.safeParse(Number((await params).matchId));
  if (!id.success) notFound();
  const visitor = await checkOrganizer(`/console/${id.data}`);
  if (visitor.status === "not_allowed") return <NotAllowed />;
  const user = visitor.status === "ok" ? visitor.user : null;
  // Without an answer from the database the console falls back to the copy saved on the laptop.
  const initial = user && (await loadConsoleState(user, id.data).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : "Could not load the match");
    return null;
  }));
  return <MatchConsole key={id.data} matchId={id.data} initial={initial} userName={user && (user.displayName || user.email)} />;
}
