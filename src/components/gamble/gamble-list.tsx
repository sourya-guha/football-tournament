import { cx, TeamName } from "@/components/ui";
import type { GambleState, Team } from "@/lib/types";

const RESULTS: Record<NonNullable<GambleState["result"]>, string> = {
  correct: "Right, +1 point",
  wrong: "Wrong, −1 point",
  drawn: "Match drawn, \u22121 point",
  missed: "Out of matches, −1 point",
};

/** How each team's gamble stands. Never say which match a sealed one is on: that stays private. An opened one without a pick shows only that it is open. */
export function GambleList({ teams, gambles, narrow = false }: {
  teams: Team[];
  gambles: GambleState[];
  /** Beside something else on a laptop, so one team per line there. */
  narrow?: boolean;
}) {
  return (
    <ul className={cx("grid gap-x-10 sm:grid-cols-2", !narrow && "lg:grid-cols-3", narrow && "lg:grid-cols-1")}>
      {teams.map((team) => {
        const gamble = gambles.find((g) => g.teamId === team.id);
        return (
          <li key={team.id} data-testid={`gambled-${team.id}`} className="flex min-h-tap items-center justify-between gap-3 border-t border-line py-2">
            <TeamName team={team} />
            {gamble && <GambleStatus gamble={gamble} className="text-right" />}
          </li>
        );
      })}
    </ul>
  );
}

export function GambleStatus({ gamble: { status, pick, result }, className }: { gamble: GambleState; className?: string }) {
  const detail = result ? RESULTS[result] : status !== "opened" ? null : pick ? "Match not finished" : "Announced on the ground";
  return (
    <span className={cx("shrink-0", className)}>
      {status === "not_gambled" && <span className="text-muted">Not gambled</span>}
      {status === "sealed" && <span className="font-semibold text-accent">Gambled, not opened</span>}
      {status === "opened" && <span className="font-semibold text-ink">Opened{pick && (pick === "win" ? ": a win" : ": a loss")}</span>}
      {detail && (
        <span className={cx("block text-sm", result === "correct" ? "text-good" : result ? "text-bad" : "text-muted")}>{detail}</span>
      )}
    </span>
  );
}
