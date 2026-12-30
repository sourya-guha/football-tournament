"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { Role } from "@/lib/types";
import { cx } from "../ui/cx";
import { Icon, type IconName } from "../ui/icons";
import { Sheet } from "../ui/sheet";
import { ADMIN_PAGES } from "./admin-pages";

type Item = { href: string; label: string };

const ITEMS: (Item & { icon: IconName })[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/table", label: "Table", icon: "table" },
  { href: "/matches", label: "Matches", icon: "matches" },
  { href: "/teams", label: "Teams", icon: "teams" },
];
const EXTRA: Item[] = [{ href: "/awards", label: "Awards" }, { href: "/gallery", label: "Gallery" }, { href: "/organizers", label: "Organizers" }];
/** Each role's own pages come after the public ones. The pages check the role themselves. */
const ROLE_ITEMS: Record<Role, Item[]> = {
  viewer: [],
  captain: [{ href: "/captain", label: "Gamble" }],
  admin: [{ href: "/dashboard", label: "Dashboard" }, { href: "/console", label: "Match console" }, ...ADMIN_PAGES],
};

const isCurrent = (path: string, href: string) => (href === "/" || href === "/admin" ? path === href : path === href || path.startsWith(`${href}/`));

/** Lights the link as soon as it is tapped, and `group-has-data-tapped/nav:` puts the old page's light out: the page itself takes a moment. */
function Tapped({ className, children }: { className: string; children: ReactNode }) {
  const { pending } = useLinkStatus();
  return <span data-tapped={pending || undefined} className={cx("group/tap contents", className)}>{children}</span>;
}

/** Laptop navigation, along the top. */
export function TopNav({ role }: { role?: Role }) {
  const path = usePathname();
  const admin = role === "admin";
  return (
    <nav aria-label="Main" className="group/nav hidden self-stretch lg:flex">
      {[...ITEMS, ...EXTRA, ...(role ? ROLE_ITEMS[role] : [])].map(({ href, label }) => {
        const current = isCurrent(path, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={cx(
              "group relative flex items-center font-semibold whitespace-nowrap -outline-offset-3",
              admin ? "px-1.5 text-sm xl:px-2.5 xl:text-base" : "px-3",
            )}
          >
            <Tapped className={current ? "text-ink group-has-data-tapped/nav:text-muted" : "text-muted group-hover:text-ink data-tapped:text-ink"}>
              {label}
              <span
                aria-hidden
                className={cx(
                  "absolute bottom-0 h-1 origin-left bg-lime transition-transform duration-250 ease-out-quick",
                  admin ? "inset-x-1.5 xl:inset-x-2.5" : "inset-x-3",
                  current ? "group-has-data-tapped/nav:scale-x-0" : "scale-x-0 group-hover:scale-x-100 group-data-tapped/tap:scale-x-100",
                )}
              />
            </Tapped>
          </Link>
        );
      })}
    </nav>
  );
}

/** Phone navigation, within thumb reach. "More" opens a sheet with everything else. */
export function BottomNav({ role, name }: { role?: Role; name?: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const more: (Item & { note?: string })[] = [
    ...EXTRA,
    { href: "/teams#rules", label: "Rules" },
    ...(role ? ROLE_ITEMS[role] : []),
    { href: "/login", label: role ? "Your account" : "Log in", note: name },
  ];
  const inMore = more.some((i) => isCurrent(path, i.href));
  const button = "press flex h-bottom-nav w-full flex-col items-center justify-center gap-1 text-sm leading-none font-semibold -outline-offset-3";
  const lit = "text-lime group-has-data-tapped/nav:text-muted";
  return (
    <>
      <nav aria-label="Main" className="night fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="group/nav grid grid-cols-5">
          {ITEMS.map(({ href, label, icon }) => {
            const current = isCurrent(path, href);
            return (
              <li key={href}>
                <Link href={href} aria-current={current ? "page" : undefined} className={button}>
                  <Tapped className={current ? lit : "text-muted data-tapped:text-lime"}>
                    <Icon name={icon} size={24} />
                    {label}
                  </Tapped>
                </Link>
              </li>
            );
          })}
          <li>
            <button type="button" aria-haspopup="dialog" aria-current={inMore || undefined} onClick={() => setOpen(true)} className={cx(button, inMore ? lit : "text-muted")}>
              <Icon name="more" size={24} />
              More
            </button>
          </li>
        </ul>
      </nav>
      <Sheet open={open} onClose={() => setOpen(false)} title="More">
        <nav aria-label="More pages">
          <ul>
            {more.map(({ href, label, note }) => (
              <li key={href} className="border-b border-line last:border-b-0">
                <Link
                  href={href}
                  onClick={() => setOpen(false)}
                  aria-current={isCurrent(path, href) ? "page" : undefined}
                  className="flex min-h-13 items-center justify-between gap-4 -outline-offset-3 aria-[current]:text-accent"
                >
                  <span className="font-headline text-xl font-extrabold">{label}</span>
                  {note && <span className="min-w-0 truncate text-muted">{note}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Sheet>
    </>
  );
}
