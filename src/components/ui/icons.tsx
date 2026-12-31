import type { ReactNode } from "react";
import type { EventType } from "@/lib/types";

/* One set: 24px grid, 1.8px round strokes, drawn in the text colour. Only the two cards carry their own colour. */

const ball = (
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m12 8.4 3.4 2.5-1.3 4H9.9l-1.3-4z" fill="currentColor" />
    <path d="M12 8.4V3.6m3.4 7.3 4.6-1.5m-5.9 5.5 2.8 3.9m-7-3.9-2.8 3.9m1.5-7.9L4 9.4" />
  </>
);
const smallBall = (cx: number, cy: number) => <circle cx={cx} cy={cy} r="2.6" fill="currentColor" />;
const net = <path d="M3 17V5h18v12" />;

const ICONS = {
  goal: ball,
  penalty_goal: (
    <>
      {net}
      <path d="M3 9.5h4m10 0h4M8 5v2m8-2v2" />
      {smallBall(12, 12)}
      <path d="M12 20h.01" strokeWidth="3" />
    </>
  ),
  penalty_miss: (
    <>
      {net}
      <path d="m9 9 6 6m0-6-6 6" />
      <path d="M12 20h.01" strokeWidth="3" />
    </>
  ),
  own_goal: (
    <>
      <path d="M21 17V5h-9" />
      {smallBall(16, 12)}
      <path d="M12 17H4m0 0 3.5-3.5M4 17l3.5 3.5" />
    </>
  ),
  shot: (
    <>
      <path d="M10 17V5h11v12" />
      {smallBall(5, 5.5)}
      <path d="m3.5 19 1.2-8" />
    </>
  ),
  shot_on_target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </>
  ),
  save: (
    <path d="M7 20.5h9.5v-3.3c1.6-1.4 2.6-3.6 3-6 .2-1.2-1.5-1.7-2-.5l-1 2.3V5.2c0-1.5-2.1-1.5-2.1 0V4.4c0-1.6-2.3-1.6-2.3 0v.8c0-1.5-2.2-1.5-2.2 0v1.6c0-1.4-2.1-1.4-2.1 0v7.4c0 1.5.4 2.5 1.2 3.3zm0-3.3h9.5" />
  ),
  foul: (
    <>
      <path d="M12.5 8.5H21v4h-3.6a5.7 5.7 0 1 1-4.9-4z" />
      <circle cx="11.5" cy="14" r="1.8" />
      <path d="M12 5.5V3m-4 3L6.5 4M16 5.7 17.5 4" />
    </>
  ),
  yellow: <rect x="6.5" y="4" width="11" height="16" rx="1.5" fill="var(--color-card-yellow)" stroke="none" />,
  red: <rect x="6.5" y="4" width="11" height="16" rx="1.5" fill="var(--color-card-red)" stroke="none" />,
  corner: (
    <>
      <path d="M7 20.5V3.5l9 3.8-9 3.7" />
      <path d="M3 20.5h18M14 20.5a7 7 0 0 0-7-7" />
    </>
  ),
  offside: (
    <>
      <path d="m5 20.5 4-17" />
      <path d="m9 3.5 10.5 2.6-2 8.3L7 11.8" />
      <path d="m14.2 4.8-2 8.3M8 7.6l10.5 2.6" />
    </>
  ),
  sub: <path d="M7.5 20V4.5m0 0L4 8m3.5-3.5L11 8m5.5-4v15.5m0 0L13 16m3.5 3.5L20 16" />,
  keeper: (
    <>
      <path d="M3 19.5V5h18v14.5" />
      <circle cx="12" cy="10" r="1.7" fill="currentColor" />
      <path d="M7 9.5 9.5 13h5L17 9.5M12 13v3.5m0 0-2 3m2-3 2 3" />
    </>
  ),
  possession: (
    <>
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <path d="M4 10a8.3 8.3 0 0 1 14.5-3.3M20 14a8.3 8.3 0 0 1-14.5 3.3M19 3v4h-4M5 21v-4h4" />
    </>
  ),
  shootout_scored: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8 12.3 2.8 2.8L16 9.5" />
    </>
  ),
  shootout_missed: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m9 9 6 6m0-6-6 6" />
    </>
  ),
  home: <path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.5" />,
  trophy: <path d="M7.5 4h9v6a4.5 4.5 0 0 1-9 0zM7.5 6H4c0 3.2 1.2 5 3.8 5.2M16.5 6H20c0 3.2-1.2 5-3.8 5.2M12 14.5V18m-4 2.5h8c0-1.7-1.5-2.5-4-2.5s-4 .8-4 2.5z" />,
  picture: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="1.5" />
      <path d="m3.5 16 4.5-4.5 4 4 3-3 5.5 5" />
      <circle cx="15.5" cy="9" r="1.3" />
    </>
  ),
  arrow: <path d="M4.5 12h15m-6-6 6 6-6 6" />,
  play: <path d="M7.5 5v14l11-7z" fill="currentColor" />,
  pause: <path d="M8.5 5.5v13m7-13v13" strokeWidth="3" />,
  sound: <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6m2.5-8.5a7.8 7.8 0 0 1 0 11" />,
  mute: <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5m0-5-5 5" />,
  live: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <path d="M12 5v14M3 9.5h3v5H3m18-5h-3v5h3" />
      <circle cx="12" cy="12" r="2.3" />
    </>
  ),
  table: <path d="M4 5h16M4 10h16M4 15h16M4 20h16M9 5v15" />,
  matches: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="1.5" />
      <path d="M3.5 10h17M8 3v4m8-4v4m-8 7h3m2.5 0h2.5m-8 3.2h3" />
    </>
  ),
  teams: <path d="M8.5 3.5 3 6.5l1.8 4.6 2.7-.9v10.3h9V10.2l2.7.9L21 6.5l-5.5-3a3.6 3.6 0 0 1-7 0z" />,
  dashboard: <path d="M4 4h7v9H4zM13.5 4H20v5h-6.5zM13.5 11.5H20V20h-6.5zM4 15.5h7V20H4z" />,
  console: (
    <>
      <circle cx="12" cy="13.5" r="7" />
      <path d="M12 10v3.5l2.5 1.5M9.5 3.5h5M12 3.5v3m5.5 1.5 1.5-1.5" />
    </>
  ),
  gamble: <path d="M3.5 6h17v12.5h-17zM4 6.5l8 6.5 8-6.5" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.6-4 3.5-6 7.5-6s6.9 2 7.5 6" />
    </>
  ),
  chevron: <path d="m6 9.5 6 6 6-6" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  alert: (
    <>
      <path d="M12 4 2.8 20h18.4z" />
      <path d="M12 10v4.5m0 2.7h.01" />
    </>
  ),
  undo: <path d="M8.5 5 4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 0 1 0 11H9" />,
  plus: <path d="M12 5v14M5 12h14" />,
  edit: <path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM13.5 7l3.5 3.5" />,
  copy: (
    <>
      <rect x="8.5" y="8.5" width="12" height="12" rx="1.5" />
      <path d="M15.5 8.5v-5h-12v12h5" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="1.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
} satisfies Record<EventType, ReactNode> & Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;
export const iconNames = Object.keys(ICONS) as IconName[];

/** Decorative unless `title` is given. Put a text label beside it wherever there is room. */
export function Icon({ name, size = 20, title, className }: { name: IconName; size?: number; title?: string; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ? `shrink-0 ${className}` : "shrink-0"}
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}
    >
      {ICONS[name]}
    </svg>
  );
}
