import Link from "next/link";
import type { Role } from "@/lib/types";
import { cx } from "../ui/cx";
import { Icon } from "../ui/icons";
import { Crest } from "./crest";
import { TopNav } from "./nav-links";

export type Account = { name: string; role: Role };

const ROLES: Record<Role, string> = { viewer: "Viewer", captain: "Captain", organizer: "Organizer", admin: "Admin" };

export function SiteHeader({ account }: { account?: Account | null }) {
  return (
    <header className="gutter flex h-16 items-center gap-6 bg-ground md:h-20 md:px-6">
      <Link href="/" className="flex shrink-0 items-center gap-3">
        <Crest size={60} priority alt="Boots & Brotherhood Cup, home" className="md:size-18" />
        <span aria-hidden className={cx("hidden font-display text-lg leading-none font-semibold whitespace-nowrap", account?.role === "admin" ? "xl:inline" : "lg:inline")}>
          Boots &amp; Brotherhood Cup
        </span>
      </Link>
      <TopNav role={account?.role} />
      <div className="ml-auto min-w-0">
        {account ? (
          <Link href="/login" className="flex min-h-tap items-center gap-2 text-dust hover:text-ivory">
            <Icon name="user" className="hidden sm:block" />
            <span className="min-w-0 text-right leading-5 sm:text-left">
              <span className="block truncate text-ivory">{account.name}</span>
              <span className="block text-sm">{ROLES[account.role]}</span>
            </span>
          </Link>
        ) : (
          <Link href="/login" className="flex min-h-tap items-center text-dust underline-offset-4 hover:text-ivory hover:underline">
            Log in
          </Link>
        )}
      </div>
    </header>
  );
}
