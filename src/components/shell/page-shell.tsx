import type { ReactNode } from "react";
import { cx } from "../ui/cx";
import { BottomNav } from "./nav-links";
import { SiteFooter } from "./site-footer";
import { SiteHeader, type Account } from "./site-header";

/** Frame for every viewer and captain page. Sections that should run edge to edge use the `page-bleed` class. */
export function PageShell({
  title,
  account,
  children,
  className,
  phoneFooter = true,
}: {
  /** The page's h1. Leave it out when the page draws its own. */
  title?: string;
  account?: Account | null;
  children: ReactNode;
  className?: string;
  /** False leaves the footer out on phones, for a page that is only a form. The menu at the bottom stays. */
  phoneFooter?: boolean;
}) {
  return (
    <>
      <a
        href="#main"
        className="absolute top-2 left-2 z-50 -translate-y-20 rounded-control bg-lime px-4 py-2 font-semibold text-navy focus:translate-y-0"
      >
        Skip to content
      </a>
      <SiteHeader account={account} />
      <main id="main" tabIndex={-1} className={cx("overflow-x-clip outline-none", !phoneFooter && "max-lg:pb-[calc(var(--spacing-bottom-nav)+env(safe-area-inset-bottom))]")}>
        <div className={cx("gutter mx-auto w-full max-w-page pt-(--page-top) pb-10 [--page-top:1rem] md:px-6 md:pb-16 md:[--page-top:1.5rem]", className)}>
          {title && <h1 className="mt-2 mb-4 font-headline text-title font-extrabold md:mb-6">{title}</h1>}
          {children}
        </div>
      </main>
      {phoneFooter ? <SiteFooter /> : <div className="max-lg:hidden"><SiteFooter /></div>}
      <BottomNav role={account?.role} name={account?.name} />
    </>
  );
}
