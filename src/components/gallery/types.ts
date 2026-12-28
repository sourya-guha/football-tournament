import type { GalleryPhoto } from "@/lib/types";

/** Everything the Gallery page shows. Public. */
export interface PublicGallery {
  madeAt: string;
  /** Added by admins, newest first. */
  photos: GalleryPhoto[];
  /** Posters, trophies and medals that came with the site. Nobody can edit or delete these here. */
  starters: GalleryPhoto[];
}
