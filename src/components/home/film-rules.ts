/** Slow or data-saving connections and reduced motion get a still picture and a play button. */
export const filmWaitsForTap = ({ reducedMotion, saveData, effectiveType }: { reducedMotion: boolean; saveData: boolean; effectiveType?: string }): boolean =>
  reducedMotion || saveData || /^(slow-2g|2g|3g)$/.test(effectiveType ?? "");
