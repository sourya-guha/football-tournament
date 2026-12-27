"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/types";
import { cx } from "../ui/cx";
import { Icon, type IconName } from "../ui/icons";
import { ADMIN_PAGES } from "./admin-pages";

type Item = { href: string; label: string; /** Where space is short. */ short?: string; icon: IconName };

const ITEMS: Item[] = [
  { href: "/", label: "Live", icon: "live" },
  { href: "/table", label: "Table", icon: "table" },
  { href: "/matches", label: "Matches", icon: "matches" },
  { href: "/teams", label: "Teams", icon: "teams" },
];
const CONSOLE: Item = { href: "/console", label: "Match console", short: "Console", icon: "console" };
/** Each role's own pages come after the public ones. The pages check the role themselves. */
const ROLE_ITEMS: Record<Role, Item[]> = {
  viewer: [],
  captain: [{ href: "/captain", label: "Gamble", icon: "gamble" }],
  admin: [{ href: "/dashboard", label: "Dashboard", icon: "dashboard" }, CONSOLE],
};
const itemsFor = (role?: Role) => [...ITEMS, ...(role ? ROLE_ITEMS[role] : [])];

const isCurrent = (path: string, href: string) => (href === "/" || href === "/admin" ? path === href : path === href || path.startsWith(`${href}/`));

/** Phones reach these from the other pages until the More menu exists. */
const MORE = [{ href: "/awards", label: "Awards" }, { href: "/gallery", label: "Gallery" }];

/** Laptop navigation, along the top. */
export function TopNav({ role }: { role?: Role }) {
  const path = usePathname();
  const admin = role === "admin";
  const wide = (i: { href: string; label: string }) => ({ ...i, wide: true });
  const items = [...itemsFor(role).map((i) => ({ ...i, wide: false })), ...MORE.map(wide), ...(admin ? ADMIN_PAGES.map(wide) : [])];
  return (
    <nav aria-label="Main" className="hidden self-stretch md:flex">
      {items.map(({ href, label, wide }) => {
        const current = isCurrent(path, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={cx(
              "items-center border-b-2 whitespace-nowrap -outline-offset-2 transition-colors",
              wide ? "hidden lg:flex" : "flex",
              admin ? "px-3 lg:px-2 xl:px-3" : "px-3 lg:px-4",
              current ? "border-ivory font-semibold" : "border-transparent text-dust hover:text-ivory",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Phone navigation, within thumb reach. */
export function BottomNav({ role }: { role?: Role }) {
  const path = usePathname();
  const items = itemsFor(role);
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 bg-cloth pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="flex">
        {items.map(({ href, label, short, icon }) => {
          const current = isCurrent(path, href);
          return (
            <li key={href} className="min-w-0 flex-1">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cx(
                  "press flex h-bottom-nav flex-col items-center justify-center gap-0.5 border-t-2 -outline-offset-2",
                  items.length > 5 ? "text-[0.6875rem] leading-4" : "text-sm",
                  current ? "border-ivory bg-cloth-raised font-semibold" : "border-transparent text-dust",
                )}
              >
                <Icon name={icon} size={24} />
                {short ?? label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
