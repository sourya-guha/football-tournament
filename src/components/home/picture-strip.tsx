"use client";

import Link from "next/link";
import type { GalleryPhoto, Team } from "@/lib/types";
import { useLive } from "../live/live-provider";

const SHOWN = 4;
/** By team id, in the order they are shown. */
const POSTERS: [teamId: number, file: string][] = [
  [2, "khela-hobe"], [5, "gooners"], [4, "inter-mommy"], [3, "revengers"], [6, "comeback-11-champions"], [1, "np-oh-yeah"],
];

export type StripPicture = Pick<GalleryPhoto, "id" | "smallUrl" | "caption">;

/** Never one that an admin has hidden. */
export function posterPictures(teams: Team[]): StripPicture[] {
  return POSTERS.flatMap(([teamId, file]) => {
    const team = teams.find((t) => t.id === teamId);
    return team && !team.posterHidden ? [{ id: `poster-${file}`, smallUrl: `/gallery/${file}.webp`, caption: `${team.name} poster` }] : [];
  });
}

/** Four pictures, linking to the gallery. Give it gallery `photos` and they come first; posters fill what is left. */
export function PictureStrip({ photos = [] }: { photos?: StripPicture[] }) {
  // Live, so that hiding a poster takes it off pages that are already open.
  const { snapshot } = useLive();
  const pictures = [...photos, ...posterPictures(snapshot.teams)].slice(0, SHOWN);
  if (pictures.length === 0) return null;
  return (
    <section aria-labelledby="gallery-title" className="page-bleed bg-pale py-10 md:py-16">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6">
        <h2 id="gallery-title" className="headline text-section">Gallery</h2>
        <Link href="/gallery" className="inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4">All pictures</Link>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {pictures.map((p) => (
          <Link key={p.id} href="/gallery" className="group press block overflow-hidden rounded-control">
            {/* eslint-disable-next-line @next/next/no-img-element -- already small, and the optimiser would cost quota */}
            <img
              src={p.smallUrl} alt={p.caption || "Picture from the gallery"} loading="lazy"
              className="aspect-3/4 w-full object-cover object-top transition-transform duration-500 ease-out-quick group-hover:scale-108"
            />
          </Link>
        ))}
      </div>
    </section>
  );
}
