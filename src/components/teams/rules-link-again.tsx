"use client";

import { useEffect } from "react";

/** Next.js ignores a link to the address already open, so "Rules" would do nothing after scrolling away from them. */
export function RulesLinkAgain() {
  useEffect(() => {
    const again = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      if (link?.hash === "#rules" && link.href === location.href) document.getElementById("rules")?.scrollIntoView();
    };
    document.addEventListener("click", again);
    return () => document.removeEventListener("click", again);
  }, []);
  return null;
}
