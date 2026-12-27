import { Icon, TeamName } from "@/components/ui";
import type { MatchView } from "./provider";

/** Each team's gamble on this match. The server opens them when it records half time. */
export function HalfTimeGambles({ view }: { view: MatchView }) {
  // Until the server has half time, which can take a while offline, nobody knows whether there are any.
  const known = view.state.match.status === "half_time";
  return (
    <section aria-label="Gambles" className="flex flex-col gap-2">
      <h2 className="font-semibold">Gambles</h2>
      {!known && <p className="bg-cloth-raised px-3 py-2">Gambles open by themselves once half time reaches the server. You don&apos;t have to wait for them.</p>}
      {[view.home, view.away].map((team) => {
        const opened = view.state.openedGambles.find((g) => g.teamId === team?.id);
        return team && (
          <div key={team.id} data-testid={`gamble-${team.id}`} className="flex flex-wrap items-center justify-between gap-x-4 bg-cloth px-3 py-3">
            <TeamName team={team} className="font-semibold" />
            {opened ? (
              <p className="flex items-center gap-2"><Icon name="check" className="text-win" /> Opened: {opened.pick === "win" ? "a win" : "a loss"}</p>
            ) : (
              <p className="text-dust">{known ? "No gamble opened" : "Not known yet"}</p>
            )}
          </div>
        );
      })}
    </section>
  );
}
