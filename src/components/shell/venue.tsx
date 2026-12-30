import { cx } from "../ui/cx";

const VENUE = "Bright Arena Football and Cricket Turf";
/** When the teams must be at the ground. The first kickoff comes from the schedule. */
export const REPORTING_TIME = "9:00";
export const VENUE_ADDRESS = "817 Fartabad Road, Garia, Rajpur Sonarpur, Kolkata 700084";
// Opens the Maps app on a phone, at the ground itself.
const VENUE_MAP = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${VENUE} Rajpur Sonarpur`)}`;

/** Where the cup is played, as a link to the map. */
export function VenueLink({ className }: { className?: string }) {
  return (
    <a href={VENUE_MAP} target="_blank" rel="noreferrer" className={cx("inline-flex min-h-tap items-center gap-1.5 font-bold underline underline-offset-4", className)}>
      <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0" fill="currentColor">
        <path fillRule="evenodd" d="M12 2a7.5 7.5 0 0 0-7.5 7.5C4.5 15 12 22 12 22s7.5-7 7.5-12.5A7.5 7.5 0 0 0 12 2Zm0 10.3a2.8 2.8 0 1 1 0-5.6 2.8 2.8 0 0 1 0 5.6Z" />
      </svg>
      <span>{VENUE}<span className="sr-only">, open the map in a new tab</span></span>
    </a>
  );
}
