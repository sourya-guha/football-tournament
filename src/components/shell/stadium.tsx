import type { ReactNode } from "react";
import { cx } from "../ui/cx";
import styles from "./stadium.module.css";

/**
 * The stadium picture and its floodlights, behind whatever stands on it. Give it a place with `className`.
 * Most pages want `Stadium`; use this alone when the content on top can't be its child.
 */
export function StadiumBackdrop({ className }: { className: string }) {
  return (
    <div aria-hidden data-testid="stadium" className={cx("night pointer-events-none overflow-clip", className)}>
      <span className={styles.pitch} />
      <span className={styles.shade} />
      <span className={cx(styles.beam, styles.left)} />
      <span className={cx(styles.beam, styles.right)} />
    </div>
  );
}

/** A floodlit section, edge to edge inside a PageShell. `first` closes the gap under the header. */
export function Stadium({ children, first = false, className }: { children: ReactNode; first?: boolean; className?: string }) {
  return (
    <section className={cx("night page-bleed relative isolate", first && "page-top", className)}>
      <StadiumBackdrop className="absolute inset-0 -z-1" />
      {children}
    </section>
  );
}
