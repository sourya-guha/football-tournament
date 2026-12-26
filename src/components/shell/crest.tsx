import Image from "next/image";
import { cx } from "../ui/cx";
import styles from "./crest.module.css";

/** The crest, with the picture's square background faded into the page around the crown, feathers and shield. */
export function Crest({ size, priority = false, alt = "", className }: { size: number; priority?: boolean; alt?: string; className?: string }) {
  return (
    <Image
      src="/brand/crest.webp"
      width={size}
      height={size}
      alt={alt}
      preload={priority}
      className={cx("shrink-0", styles.crest, className)}
    />
  );
}
