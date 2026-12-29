import { CREDIT } from "./credit";
import { Crest } from "./crest";
import { VENUE_ADDRESS, VenueLink } from "./venue";

export function SiteFooter() {
  return (
    <footer className="night gutter flex flex-col items-center gap-3 pt-10 pb-[calc(var(--spacing-bottom-nav)+env(safe-area-inset-bottom)+2.5rem)] text-center lg:pb-10">
      <Crest size={96} />
      <p className="font-headline text-[clamp(1.4375rem,3.6vw,2.375rem)] leading-tight font-extrabold">{CREDIT}</p>
      <p className="text-muted">Boots &amp; Brotherhood Cup, Season 1. 1 January 2027.</p>
      <div>
        <VenueLink />
        <p className="text-muted">{VENUE_ADDRESS}</p>
      </div>
    </footer>
  );
}
