import Link from "next/link";
import type { Role } from "@/lib/types";
import { cx } from "../ui/cx";
import { Icon } from "../ui/icons";
import { Crest } from "./crest";
import { TopNav } from "./nav-links";

export type Account = { name: string; role: Role };

const ROLES: Record<Role, string> = { viewer: "Viewer", captain: "Captain", admin: "Admin" };

/** Stays on top while the page scrolls. On phones the menu and account are in the bar at the bottom. */
export function SiteHeader({ account }: { account?: Account | null }) {
  // An admin's menu needs the room the name would take.
  const admin = account?.role === "admin";
  return (
    <header className="night sticky top-0 z-40">
      <div className={cx("gutter mx-auto flex h-header items-center gap-3 md:px-6 lg:h-header-wide", admin ? "max-w-[96rem]" : "max-w-page")}>
        <Link href="/" className="mr-auto flex min-h-tap shrink-0 items-center gap-2.5">
          <Crest size={56} priority alt="Boots & Brotherhood Cup, home" className="size-11 lg:size-14" />
          <span aria-hidden className={cx("font-headline text-[1.3125rem] leading-none font-extrabold whitespace-nowrap", admin && "lg:hidden 2xl:inline")}>
            Boots &amp; Brotherhood Cup
          </span>
        </Link>
        <TopNav role={account?.role} />
        {account ? (
          <Link href="/login" className="hidden min-h-tap min-w-0 items-center gap-2 pl-1 text-muted hover:text-ink lg:flex">
            <Icon name="user" className={admin ? "hidden xl:block" : ""} />
            <span className="max-w-32 min-w-0 leading-5">
              <span className="block truncate text-ink">{account.name}</span>
              <span className="block text-sm">{ROLES[account.role]}</span>
            </span>
          </Link>
        ) : (
          <Link href="/login" className="hidden min-h-tap items-center px-3 font-semibold text-muted hover:text-ink lg:flex">
            Log in
          </Link>
        )}
      </div>
    </header>
  );
}
