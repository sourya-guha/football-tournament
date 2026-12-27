import type { ReactNode } from "react";
import { cx } from "../ui/cx";
import { BottomNav } from "./nav-links";
import { SiteHeader, type Account } from "./site-header";

/** Frame for every viewer and captain page. Wrap sections that should run edge to edge in `-mx-4 md:-mx-6`. */
export function PageShell({
  title,
  account,
  children,
  className,
}: {
  /** The page's h1. Leave it out when the page draws its own. */
  title?: string;
  account?: Account | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <>
      <a
        href="#main"
        className="absolute top-2 left-2 z-50 -translate-y-20 rounded-control bg-gold px-4 py-2 font-semibold text-ground focus:translate-y-0"
      >
        Skip to content
      </a>
      <SiteHeader account={account} />
      <main
        id="main"
        tabIndex={-1}
        className={cx(
          "gutter mx-auto w-full max-w-6xl pt-4 pb-[calc(var(--spacing-bottom-nav)+env(safe-area-inset-bottom)+2.5rem)] outline-none md:px-6 md:pt-6 md:pb-16",
          className,
        )}
      >
        {title && <h1 className="mb-4 font-display text-2xl font-bold md:mb-6 md:text-3xl">{title}</h1>}
        {children}
      </main>
      <BottomNav admin={account?.role === "admin"} />
    </>
  );
}
