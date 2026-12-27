import Link from "next/link";
import type { Role } from "@/lib/types";
import { Icon } from "../ui/icons";
import { Crest } from "./crest";
import { TopNav } from "./nav-links";

/** `href` defaults to where that role works. */
export type Account = { name: string; role: Role; href?: string };

const ROLES: Record<Role, { label: string; href: string }> = {
  viewer: { label: "Viewer", href: "/login" },
  captain: { label: "Captain", href: "/captain" },
  organizer: { label: "Organizer", href: "/console" },
  admin: { label: "Admin", href: "/admin" },
};

export function SiteHeader({ account }: { account?: Account | null }) {
  return (
    <header className="gutter flex h-16 items-center gap-6 bg-ground md:h-20 md:px-6">
      <Link href="/" className="flex shrink-0 items-center gap-3">
        <Crest size={60} priority alt="Boots & Brotherhood Cup, home" className="md:size-18" />
        <span aria-hidden className="hidden font-display text-lg leading-none font-semibold lg:inline">
          Boots &amp; Brotherhood Cup
        </span>
      </Link>
      <TopNav admin={account?.role === "admin"} />
      <div className="ml-auto min-w-0">
        {account ? (
          <Link href={account.href ?? ROLES[account.role].href} className="flex min-h-tap items-center gap-2 text-dust hover:text-ivory">
            <Icon name="user" className="hidden sm:block" />
            <span className="min-w-0 text-right leading-5 sm:text-left">
              <span className="block truncate text-ivory">{account.name}</span>
              <span className="block text-sm">{ROLES[account.role].label}</span>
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
