import type { Team } from "@/lib/types";

export interface Poster { src: string; width: number; height: number }

const poster = (file: string, width: number, height: number): Poster => ({ src: `/posters/${file}.webp`, width, height });

const POSTERS: Record<number, Poster> = {
  1: poster("np-oh-yeah", 900, 963),
  2: poster("khela-hobe", 893, 1600),
  3: poster("revengers", 896, 1119),
  4: poster("inter-mommy", 900, 1350),
  5: poster("gooners", 768, 1280),
  6: poster("comeback-11-champions", 864, 1152),
};

/**
 * Null when an admin has hidden it. Ask only while drawing on the server, and never pass on a hidden one's
 * address: it must not be anywhere in the page.
 */
export const posterOf = (team: Pick<Team, "id" | "posterHidden">): Poster | null =>
  team.posterHidden ? null : (POSTERS[team.id] ?? null);

/** The top of it, small, for a card on the Teams page. Null when hidden, as above. */
export const cardPosterOf = (team: Pick<Team, "id" | "posterHidden">): Poster | null => {
  const whole = posterOf(team);
  return whole && { src: whole.src.replace("/posters/", "/posters/cards/"), width: 720, height: 648 };
};
