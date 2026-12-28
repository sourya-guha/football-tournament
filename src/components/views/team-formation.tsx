import Link from "next/link";
import type { Player, Team } from "@/lib/types";
import { cx } from "../ui/cx";
import { teamPaint } from "../ui/team-colours";
import { SHIRT_PATH } from "../ui/team-name";
import styles from "./team-formation.module.css";
import { pitchLines } from "./pitch-lines";

const BADGES = { captain: ["C", "Captain"], vice: ["VC", "Vice-captain"] } as const;
const COUNTS = [["DEF", "defender"], ["MID", "midfielder"], ["FWD", "forward"]] as const;

/**
 * The whole squad standing on turf by position, attack at the top. It is a rough picture and not a line-up:
 * the six who start are chosen before each match and shown on its page.
 */
export function TeamFormation({ team, squad }: { team: Team; squad: Player[] }) {
  const lines = pitchLines(squad.map((player) => ({ player, isKeeper: player.position === "GK" }))).reverse();
  const paint = teamPaint(team);
  const shape = COUNTS.flatMap(([position, word]) => {
    const n = squad.filter((p) => p.position === position).length;
    return n > 0 ? [`${n} ${word}${n === 1 ? "" : "s"}`] : [];
  });
  return (
    <figure>
      <div className={cx("night", styles.turf)} style={paint.style}>
        <div aria-hidden className={styles.lines}><i /><i /><i /><i /></div>
        {lines.map((line) => (
          <ul key={line.map((p) => p.id).join()} className="relative flex justify-evenly gap-1">
            {line.map((p) => {
              const badge = p.squadRole && BADGES[p.squadRole];
              return (
                <li key={p.id} className="min-w-0 basis-24">
                  <Link href={`/players/${p.id}`} className="group flex flex-col items-center gap-1 text-center text-sm leading-4 font-semibold">
                    <span className="relative">
                      <svg aria-hidden viewBox="0 0 32 32" width={48} height={48} className={styles.shirt}>
                        <path d={SHIRT_PATH} fill={paint.colour} stroke="#fff" strokeWidth="1" strokeLinejoin="round" />
                        <text x="16" y="23" textAnchor="middle" fill={paint.ink} fontSize="13" className="figures">{p.jerseyNo}</text>
                      </svg>
                      {badge && (
                        <span className="absolute -top-1 -right-2 rounded-control bg-lime px-1 text-sm leading-5 font-bold text-navy">
                          <span aria-hidden>{badge[0]}</span><span className="sr-only">{badge[1]}</span>
                        </span>
                      )}
                    </span>
                    <span className="max-w-full rounded-control bg-page px-1.5 py-0.5 break-words group-hover:underline">{p.name}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ))}
      </div>
      <figcaption className="mt-2 text-sm text-muted">
        The squad by position: {shape.join(", ")}. The 6 who start are chosen before each match.
      </figcaption>
    </figure>
  );
}
