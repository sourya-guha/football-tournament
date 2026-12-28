"use client";

import { countdownParts } from "../views/helpers";
import { useServerNow, type ServerTime } from "../views/use-server-now";

/** Hidden from screen readers, which get the date and time beside it. */
export function Countdown({ to, time }: { to: string; time: ServerTime }) {
  const left = Date.parse(to) - useServerNow(time, 1000, Date.parse(to));
  if (left <= 0) return <p className="headline text-center text-2xl">Kickoff any moment now</p>;
  const { days, hours, minutes, seconds } = countdownParts(left);
  const parts: [number, string][] = [[hours, "hours"], [minutes, "min"], [seconds, "sec"]];
  if (days > 0) parts.unshift([days, days === 1 ? "day" : "days"]);
  return (
    <div aria-hidden data-testid="countdown" className="flex justify-center gap-6 md:gap-10">
      {parts.map(([n, unit], i) => (
        <span key={unit} className="flex min-w-12 flex-col items-center">
          <span className="figures text-3xl leading-none font-black md:text-[5rem]">{i === 0 ? n : String(n).padStart(2, "0")}</span>
          <span className="font-semibold">{unit}</span>
        </span>
      ))}
    </div>
  );
}
