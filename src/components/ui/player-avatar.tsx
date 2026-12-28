import Image from "next/image";
import type { Player } from "@/lib/types";
import { cx } from "./cx";

/** Portrait like a sticker-album card: the photo, or the jersey number until there is one. Place the name beside it. */
export function PlayerAvatar({
  player,
  size = 44,
  className,
}: {
  player: Pick<Player, "name" | "photoUrl" | "jerseyNo">;
  /** Width in px. The height is a quarter more. */
  size?: number;
  className?: string;
}) {
  const height = Math.round(size * 1.25);
  return (
    <span
      className={cx("relative grid shrink-0 place-items-center overflow-hidden rounded-control bg-raised text-white", className)}
      style={{ width: size, height }}
    >
      {player.photoUrl ? (
        // Photos are already resized before upload, so the optimiser would only cost quota.
        <Image src={player.photoUrl} alt="" fill unoptimized className="object-cover" sizes={`${size}px`} />
      ) : (
        <>
          <svg viewBox="0 0 40 50" aria-hidden className="absolute inset-0 size-full">
            <path d="M0 21 12 13c4 5 12 5 16 0l12 8v29H0z" fill="var(--color-royal)" />
          </svg>
          <span aria-hidden className="figures relative translate-y-[18%] leading-none" style={{ fontSize: Math.max(14, size * 0.46) }}>
            {player.jerseyNo}
          </span>
        </>
      )}
    </span>
  );
}
