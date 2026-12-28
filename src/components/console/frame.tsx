"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button, buttonClass, cx, Icon } from "@/components/ui";
import type { QueueItem } from "@/lib/offline/queue";
import type { MatchEvent, Player } from "@/lib/types";
import { useConnection, useStore } from "./provider";
import { itemText } from "./words";

/** White panels on pale blue: turns the page and panel colours round for everything inside, shared components too. */
export const CONSOLE_GROUND = "bg-page text-ink [--color-page:#eef5ff] [--color-surface:#ffffff]";

/** Header, connection status and anything that needs attention, for every console page. */
export function ConsoleFrame({ title, back, userName, underMenu = false, fit = false, view, children }: {
  title: string;
  back?: { href: string; label: string };
  userName: string | null;
  /** The site header is above, and a page may have only one. */
  underMenu?: boolean;
  /** Fill the window exactly on a laptop, so nothing needed during play is below the fold. */
  fit?: boolean;
  /** Puts names to refused changes for this match. */
  view?: { matchId: number; player: (id: string | null) => Player | null; events: MatchEvent[] } | null;
  children: ReactNode;
}) {
  const Bar = underMenu ? "section" : "header";
  return (
    <div className={cx("flex min-h-dvh flex-col", CONSOLE_GROUND, fit && "lg:h-dvh lg:min-h-160 lg:overflow-hidden")}>
      <Bar aria-label={underMenu ? title : undefined} className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-6 night px-4 lg:px-5">
        {back && (
          <Link href={back.href} className="flex min-h-tap-console items-center gap-1 text-muted hover:text-ink">
            <Icon name="chevron" className="rotate-90" />
            {back.label}
          </Link>
        )}
        <h1 className="headline text-xl">{title}</h1>
        <ConnectionStatus />
        {userName && <span className="max-w-48 truncate text-sm text-muted">{userName}</span>}
      </Bar>
      <Attention view={view ?? null} />
      <main id="main" className="flex min-h-0 flex-1 flex-col">{children}</main>
    </div>
  );
}

function ConnectionStatus() {
  const { text, connected, ready, waiting, refused } = useConnection();
  const dot = !connected ? "bg-bad" : !ready ? "bg-muted" : refused ? "bg-bad" : waiting ? "bg-accent" : "bg-good";
  return (
    <p role="status" data-testid="connection" className="ml-auto flex items-center gap-2 font-semibold">
      <span aria-hidden className={cx("size-2.5 shrink-0 rounded-full", dot)} />
      {text}
    </p>
  );
}

/** A waiting change that keeps failing blocks those behind it, so it is shown like a refused one. */
const isStuck = (i: QueueItem) => i.state === "waiting" && i.attempts >= 5 && i.error !== null;

function Attention({ view }: { view: { matchId: number; player: (id: string | null) => Player | null; events: MatchEvent[] } | null }) {
  const { items, blocked, connected, waiting } = useConnection();
  const problems = items.filter((i) => i.state === "refused" || (connected && !blocked && isStuck(i)));
  return (
    <>
      {blocked && (
        <div role="alert" className="flex shrink-0 flex-wrap items-center gap-4 border-l-4 border-bad bg-surface px-4 py-1">
          <p className="flex-1">
            {blocked === "not_signed_in" ? "You're logged out, so nothing can be sent." : "This account may not run matches, so nothing can be sent."}{" "}
            Everything you record is kept on this laptop until an admin logs in here.
          </p>
          <a href="/login" target="_blank" rel="noreferrer" className={buttonClass("quiet", "console")}>Log in, in a new tab</a>
        </div>
      )}
      {!connected && waiting > 0 && (
        <p className="shrink-0 border-l-4 border-accent bg-surface px-4 py-2">
          Keep this tab open. {waiting === 1 ? "One change is" : `${waiting} changes are`} saved on this laptop and will be sent when the connection is back.
        </p>
      )}
      {problems.length > 0 && (
        <section aria-label="Changes the server refused" className="max-h-34 shrink-0 overflow-y-auto border-l-4 border-bad bg-surface">
          {problems.map((item) => (
            <Problem
              key={item.id}
              item={item}
              text={view?.matchId === item.matchId
                ? itemText(item, view.player, (id) => view.events.find((e) => e.id === id))
                : `Match ${item.matchId}: ${itemText(item, () => null, () => undefined)}`}
            />
          ))}
        </section>
      )}
    </>
  );
}

function Problem({ item, text }: { item: QueueItem; text: string }) {
  const store = useStore();
  const [sure, setSure] = useState(false);
  return (
    <div role="alert" className="flex items-center gap-2 px-4 py-1">
      <Icon name="alert" className="text-bad" />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">{item.state === "refused" ? "Not accepted" : "Not getting through"}: {text}.</span> {item.error}
      </p>
      <Button size="console" variant="quiet" onClick={() => void store.retry(item)}>Retry</Button>
      <Button size="console" variant={sure ? "danger" : "quiet"} onBlur={() => setSure(false)} onClick={() => (sure ? void store.queue.discard(item.id) : setSure(true))}>
        {sure ? "Discard for good" : "Discard"}
      </Button>
    </div>
  );
}
