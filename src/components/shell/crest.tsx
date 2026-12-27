import Image from "next/image";
import { cx } from "../ui/cx";

/** The gold crest, cut out of its background. Best on navy. */
export function Crest({ size, priority = false, alt = "", className }: { size: number; priority?: boolean; alt?: string; className?: string }) {
  return <Image src="/brand/crest.webp" width={size} height={size} alt={alt} preload={priority} className={cx("shrink-0", className)} />;
}
