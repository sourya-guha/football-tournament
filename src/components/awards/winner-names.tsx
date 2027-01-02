import type { ShownAward } from "./types";

/** Who won, and the line under it. Two who share an award are each named with their team. */
export function WinnerNames({ award, small }: { award: ShownAward; small?: string }) {
  return (
    <>
      {award.shared ? award.shared.map((p) => (
        <p key={`${p.name}/${p.team}`} className="mb-1">
          <span className="block font-bold text-trophy">{p.name}</span>
          {p.team && <span className={small}>{p.team}</span>}
        </p>
      )) : <p className="font-bold text-trophy">{award.winner}</p>}
      {award.detail && <p className={small}>{award.detail}</p>}
    </>
  );
}
