import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CaptainView } from "@/components/captain/captain-view";
import { LiveProvider } from "@/components/live/live-provider";
import { PageShell } from "@/components/shell";
import { StatusMessage } from "@/components/ui";
import { getUser } from "@/lib/server/auth";
import { loadTournament } from "@/lib/server/data";
import { myGamble } from "@/lib/server/gambles";
import { buildSnapshot } from "@/lib/server/snapshot";
import { noteCaptainVisit } from "@/lib/server/visits";

export const metadata: Metadata = { title: "Your team" };

export default async function CaptainPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/captain");
  if (user.role !== "captain" || user.teamId === null) redirect("/login");
  const [data, gamble] = await Promise.all([loadTournament(), myGamble(user), noteCaptainVisit(user)]);
  return (
    <PageShell account={{ name: user.displayName || user.email, role: user.role, href: "/login" }}>
      {gamble.ok ? (
        <LiveProvider initial={buildSnapshot(data, new Date().getTime())}>
          <CaptainView teamId={user.teamId} players={data.players.filter((p) => p.teamId === user.teamId)} gamble={gamble.data} />
        </LiveProvider>
      ) : (
        <StatusMessage tone="error">{gamble.error}</StatusMessage>
      )}
    </PageShell>
  );
}
