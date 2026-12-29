import type { ReactNode } from "react";
import { cx } from "../ui/cx";
import styles from "./photo-stage.module.css";

/**
 * A photo with the page's h1 on it and the content in front, edge to edge at the top of a PageShell without a title.
 * Small text must stand on a solid colour: only the title is readable on the photo.
 */
export function PhotoStage({ title, photo, children }: { title: string; photo: "rooftop" | "sunset"; children: ReactNode }) {
  return (
    <section className={cx("night page-bleed page-top relative isolate pb-8 lg:pb-16", styles[photo])}>
      <div aria-hidden data-testid="photo" className={styles.scene}><div className={styles.picture} /></div>
      <h1 className={cx(styles.title, "pt-2 font-headline text-[3rem] leading-none font-black text-shadow-[0_2px_14px_#02081a] lg:pt-6 lg:pb-5 lg:text-[4.75rem]")}>{title}</h1>
      {children}
    </section>
  );
}
