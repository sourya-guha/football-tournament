import type { CSSProperties } from "react";
import type { Match, OpenedGamble, Team } from "@/lib/types";
import { cx } from "../ui/cx";
import { Icon } from "../ui/icons";
import { EVENT_LABELS, eventMinute, matchLabel } from "../ui/labels";
import { TeamName, TeamShirt } from "../ui/team-name";
import { EventList } from "./event-list";
import {
  gambleSeals,
  isGoal,
  layoutRail,
  playedShares,
  type Elapsed,
  type PerBand,
  type PlacedChip,
  type RailEvent,
  type RailLayout,
  type Seal,
  type Side,
} from "./layout";
import styles from "./match-rail.module.css";

export type RailSize = "full" | "compact" | "line";

type Props = {
  match: Match;
  home: Team | null;
  away: Team | null;
  events: RailEvent[];
  gambles?: OpenedGamble[];
  elapsed: Elapsed;
  size?: RailSize;
  className?: string;
};

/** px sizes. Chip widths are fixed so that layout.ts can keep them apart without measuring text. */
const SIZES = {
  full: { lane: 30, pad: 12, seal: 40, gaps: [64, 88, 120] as PerBand },
  compact: { lane: 28, pad: 9, seal: 34, gaps: [56, 64, 88] as PerBand },
};
const NAME_CHARS = 14;

function chipLabel(event: RailEvent): string {
  const name = event.playerName ?? "";
  return name.length > NAME_CHARS ? `${name.slice(0, NAME_CHARS - 1).trimEnd()}…` : name;
}

export function MatchRail({ size = "full", ...props }: Props) {
  return size === "line" ? <LineRail {...props} /> : <FullRail size={size} {...props} />;
}

function FullRail({ match, home, away, events, gambles = [], elapsed, size, className }: Props & { size: "full" | "compact" }) {
  const spec = SIZES[size];
  const minute = (e: RailEvent) => eventMinute(e, match.halfLengthS);
  const layout = layoutRail({
    match,
    events,
    elapsed,
    gaps: spec.gaps,
    chipWidth: (event, band) => {
      if (size === "compact") return 26;
      const text = 30 + minute(event).length * 7;
      const name = chipLabel(event);
      return band === 2 && name ? text + 6 + name.length * 7.5 : text;
    },
  });
  const seals = gambleSeals(match, events, gambles);
  const played = playedShares(match, layout.halves, elapsed);
  const { laneCount } = layout;
  const vars = {
    "--split": layout.split,
    "--lane": `${spec.lane}px`,
    "--line-pad": `${spec.pad}px`,
    "--seal-room": seals.length ? `${spec.seal}px` : "0px",
    ...perBand("--gap", spec.gaps, "px"),
    ...perBand("--h", laneCount.home),
    ...perBand("--a", laneCount.away),
  } as CSSProperties;

  return (
    <div className={cx(size === "compact" && "flex gap-2", className)}>
      {size === "full" ? (
        <TeamName team={home} shirtSize={20} className="mb-2 text-sm" />
      ) : (
        // The score above already names the teams, so shirts are enough to say whose side is whose.
        <span aria-hidden className="flex flex-col justify-between">
          <TeamShirt team={home} size={20} />
          <TeamShirt team={away} size={20} />
        </span>
      )}
      <div aria-hidden data-testid="rail" className={cx(styles.track, size === "compact" && "flex min-h-11 items-center")}>
        <div className={styles.plane} style={vars}>
          <Half half={1} layout={layout} played={played[0]} live={match.status === "first_half"} />
          <Half half={2} layout={layout} played={played[1]} live={match.status === "second_half"} />
          <Interval match={match} seals={seals} size={size} />
          {layout.chips.map((chip) => (
            <Chip key={chip.event.id} chip={chip} minute={size === "full" ? minute(chip.event) : null} />
          ))}
        </div>
      </div>
      {size === "full" && <TeamName team={away} shirtSize={20} className="mt-2 text-sm" />}
      <div className="sr-only">
        <EventList match={match} home={home} away={away} events={events} gambles={gambles} />
      </div>
    </div>
  );
}

function perBand(name: string, values: PerBand, unit = ""): Record<string, string> {
  return Object.fromEntries(values.map((v, i) => [`${name}${i}`, `${v}${unit}`]));
}

function Half({ half, layout, played, live }: { half: 1 | 2; layout: RailLayout; played: number; live: boolean }) {
  const { regularMs, totalMs } = layout.halves[half - 1]!;
  const regular = regularMs / totalMs;
  return (
    <div className={styles.half} style={{ "--second": half - 1 } as CSSProperties}>
      <span className="absolute left-0 h-0.5 -translate-y-1/2 bg-dust/40" style={{ width: `${regular * 100}%` }} />
      {regular < 1 && (
        <>
          <span
            data-testid={`stoppage-${half}`}
            className="absolute right-0 h-0 -translate-y-1/2 border-t-2 border-dotted border-dust/70"
            style={{ width: `${(1 - regular) * 100}%` }}
          />
          {played > regular && (
            <span
              className="absolute h-0 -translate-y-1/2 border-t-4 border-dotted border-ivory"
              style={{ left: `${regular * 100}%`, width: `${(played - regular) * 100}%` }}
            />
          )}
          <span className="absolute h-2.5 w-px -translate-y-1/2 bg-dust" style={{ left: `${regular * 100}%` }} />
        </>
      )}
      <span className="absolute left-0 h-1 -translate-y-1/2 bg-ivory" style={{ width: `${Math.min(played, regular) * 100}%` }} />
      <span className="absolute left-0 h-3 w-0.5 -translate-y-1/2 bg-dust" />
      <span className="absolute right-0 h-3 w-0.5 -translate-y-1/2 bg-dust" />
      {live && (
        <span
          data-testid="playhead"
          className="absolute z-2 size-3 -translate-1/2 rounded-full bg-live outline-2 outline-ground"
          style={{ left: `${played * 100}%` }}
        />
      )}
    </div>
  );
}

function Interval({ match, seals, size }: { match: Match; seals: Seal[]; size: "full" | "compact" }) {
  const now = match.status === "half_time";
  const place = (side: Side): CSSProperties =>
    side === "home"
      ? { bottom: "calc(100% - var(--line-y) + var(--line-pad))" }
      : { top: "calc(var(--line-y) + var(--line-pad))" };
  return (
    <div className={styles.interval}>
      <span
        className={cx("absolute inset-x-0 -translate-y-1/2 text-center text-sm leading-none", now ? "font-semibold text-live" : "text-dust")}
        style={{ top: "var(--line-y)" }}
      >
        HT
      </span>
      {seals.map((seal) => (
        <span key={seal.side} className="absolute inset-x-0 flex justify-center" style={place(seal.side)}>
          <WaxSeal seal={seal} size={size === "full" ? 38 : 32} />
        </span>
      ))}
    </div>
  );
}

/** Pressed wax: the pick until full time, then the point it earned. */
function WaxSeal({ seal, size }: { seal: Seal; size: number }) {
  const text = seal.points === null ? (seal.pick === "win" ? "Win" : "Lose") : seal.points > 0 ? "+1" : seal.points < 0 ? "\u22121" : "0";
  return (
    <span className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full">
        <path
          d="M20 1.5c3 0 4.5 2.2 7.2 2.9 2.8.8 5.2 0 7 2.3 1.7 2.2.6 4.6 1.6 7.2s3.2 4 2.9 6.9c-.3 2.8-2.7 3.8-3.5 6.5-.9 2.7.2 5.2-2 7.2-2.2 1.9-4.6.9-7.2 1.9-2.5 1-3.9 2.9-6.7 2.6-2.8-.2-3.9-2.5-6.5-3.2-2.7-.8-5.2.3-7.1-1.8-2-2.1-.9-4.5-1.9-7.1s-3-3.9-2.7-6.7 2.5-3.9 3.3-6.6-.2-5 1.8-7 4.4-1.1 7-2.2S17 1.5 20 1.5z"
          fill="var(--color-ribbon)"
        />
        <circle cx="20" cy="20" r="14" fill="none" stroke="var(--color-ground)" strokeOpacity=".45" strokeWidth="1.5" />
      </svg>
      <span className="figures relative text-sm leading-none text-ivory">{text}</span>
    </span>
  );
}

function Chip({ chip, minute }: { chip: PlacedChip; minute: string | null }) {
  const { event, side } = chip;
  const vars = {
    "--at": chip.at,
    "--second": event.half - 1,
    ...perBand("--l", chip.lanes),
    ...perBand("--w", chip.widths),
  } as CSSProperties;
  const goal = isGoal(event);
  const name = chipLabel(event);
  return (
    <>
      <span className={cx(styles.stem, styles[side], goal ? "bg-gold" : "bg-dust/70")} style={vars} />
      <span
        data-testid="rail-chip"
        data-type={event.type}
        title={`${EVENT_LABELS[event.type]}${event.playerName ? `, ${event.playerName}` : ""}`}
        className={cx(
          styles.chip,
          styles[side],
          "flex items-center gap-0.5 overflow-hidden rounded-control pl-1 whitespace-nowrap",
          goal ? "bg-gold text-ground" : "bg-cloth-raised text-ivory",
        )}
        style={vars}
      >
        <Icon name={event.type} size={18} />
        {minute && <span className="figures text-sm">{minute}</span>}
        {minute && name && <span className={cx(styles.name, "ml-1 text-sm")}>{name}</span>}
      </span>
    </>
  );
}

/** Schedule rows: progress, with a mark for each goal. */
function LineRail({ match, home, away, events, elapsed, className }: Props) {
  const goals = events.filter((e) => isGoal(e) && !e.voided);
  const layout = layoutRail({ match, events: goals, elapsed, gaps: [10, 10, 10], chipWidth: () => 0 });
  const played = playedShares(match, layout.halves, elapsed);
  const flex = (half: 0 | 1) => (half === 0 ? layout.split : 1 - layout.split);
  const names = `${home?.name ?? "Home"} v ${away?.name ?? "Away"}`;
  const percent = Math.round((played[0] * layout.split + played[1] * (1 - layout.split)) * 100);
  return (
    <div role="img" aria-label={`${matchLabel(match)}, ${names}: ${percent}% played`} className={cx("flex h-4 items-center gap-2.5", className)}>
      {([0, 1] as const).map((half) => (
        <span key={half} className="relative h-0.5 bg-dust/40" style={{ flexGrow: flex(half), flexBasis: 0 }}>
          <span className="absolute inset-y-0 left-0 bg-ivory" style={{ width: `${played[half] * 100}%` }} />
          {layout.chips
            .filter((c) => c.event.half === half + 1)
            .map((c) => (
              <span
                key={c.event.id}
                className={cx("absolute h-1.5 w-0.5 -translate-x-1/2 bg-gold", c.side === "home" ? "bottom-full" : "top-full")}
                style={{ left: `${c.at * 100}%` }}
              />
            ))}
          {((half === 0 && match.status === "first_half") || (half === 1 && match.status === "second_half")) && (
            <span className="absolute top-1/2 size-2 -translate-1/2 rounded-full bg-live" style={{ left: `${played[half] * 100}%` }} />
          )}
        </span>
      ))}
    </div>
  );
}
