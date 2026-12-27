const KEY = "bbc-intro-seen";

/** Slow or data-saving connections get the still picture and may ask for the video; reduced motion never starts one by itself. */
export type IntroMode = "none" | "still" | "video";

export type IntroConditions = { seen: boolean; reducedMotion: boolean; saveData: boolean; effectiveType?: string };

export function decideIntro({ seen, reducedMotion, saveData, effectiveType }: IntroConditions): IntroMode {
  if (seen) return "none";
  return reducedMotion || saveData || /^(slow-2g|2g|3g)$/.test(effectiveType ?? "") ? "still" : "video";
}

/**
 * Runs before the page is first painted, and shows the cover just before it to a first-time visitor.
 * Slow connections are left alone, because there the score matters more than a clean start.
 */
export const COVER_SCRIPT = `try{var c=navigator.connection||{};if(localStorage.getItem("${KEY}")===null&&!c.saveData&&!/^(slow-2g|2g|3g)$/.test(c.effectiveType||""))document.currentScript.previousElementSibling.hidden=false}catch(e){}`;

let seenHere = false;

/** If storage is blocked we cannot tell a first visit from a tenth, so we never show the intro twice in one page load. */
export function introSeen(): boolean {
  if (seenHere) return true;
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function markIntroSeen() {
  seenHere = true;
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // Blocked: remembered for this page load only.
  }
}

/** For tests and the preview page. */
export function forgetIntro() {
  seenHere = false;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}
