"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "../ui/cx";
import { Icon, type IconName } from "../ui/icons";

const ITEMS: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Live", icon: "live" },
  { href: "/table", label: "Table", icon: "table" },
  { href: "/matches", label: "Matches", icon: "matches" },
  { href: "/teams", label: "Teams", icon: "teams" },
];
const ADMIN_ITEMS: typeof ITEMS = [...ITEMS, { href: "/dashboard", label: "Dashboard", icon: "dashboard" }];

const isCurrent = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

/** Laptop navigation, along the top. */
export function TopNav({ admin = false }: { admin?: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="hidden self-stretch md:flex">
      {(admin ? ADMIN_ITEMS : ITEMS).map(({ href, label }) => {
        const current = isCurrent(path, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={cx(
              "flex items-center border-b-2 px-4 -outline-offset-2 transition-colors",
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
export function BottomNav({ admin = false }: { admin?: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 bg-cloth pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="flex">
        {(admin ? ADMIN_ITEMS : ITEMS).map(({ href, label, icon }) => {
          const current = isCurrent(path, href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cx(
                  "press flex h-bottom-nav flex-col items-center justify-center gap-0.5 border-t-2 text-sm -outline-offset-2",
                  current ? "border-ivory bg-cloth-raised font-semibold" : "border-transparent text-dust",
                )}
              >
                <Icon name={icon} size={24} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
