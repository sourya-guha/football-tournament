import type { Metadata } from "next";
import Link from "next/link";
import { DOOR_PAGE } from "@/components/auth/door-styles";
import { LoginForm } from "@/components/auth/login-form";
import { ADMIN_PAGES, PageShell } from "@/components/shell";
import { Button, buttonClass } from "@/components/ui";
import { safePath } from "@/lib/safe-path";
import { getUser } from "@/lib/server/auth";
import { logOut } from "../actions";

export const metadata: Metadata = { title: "Log in" };

const WORK = {
  captain: { href: "/captain", label: "Go to your team" },
  admin: { href: "/console", label: "Open the match console" },
} as const;

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[]; problem?: string | string[]; ask?: string | string[] }> }) {
  const [user, query] = await Promise.all([getUser(), searchParams]);
  const next = safePath(typeof query.next === "string" ? query.next : null, "/login");

  if (!user) {
    return (
      <PageShell className={DOOR_PAGE} phoneFooter={false}>
        <LoginForm next={next} google={process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "on"} linkProblem={query.problem === "link"} start={query.ask === "create" || query.ask === "forgot" ? query.ask : "login"} />
      </PageShell>
    );
  }
  const work = user.role === "viewer" || user.role === "admin" ? null : WORK[user.role];
  return (
    <PageShell title="Your account" account={{ name: user.displayName || user.email, role: user.role }}>
      <p>You&apos;re logged in as {user.email}.</p>
      {user.role === "viewer" && <p className="mt-2 max-w-prose text-muted">If you&apos;re a captain, ask the admin to set up your account.</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        {work && <Link href={work.href} className={buttonClass("primary")}>{work.label}</Link>}
        {user.role === "admin" && ADMIN_PAGES.map((p) => <Link key={p.href} href={p.href} className={buttonClass("quiet", undefined, "lg:hidden")}>{p.label}</Link>)}
        <form action={logOut}><Button type="submit" variant="quiet">Log out</Button></form>
      </div>
    </PageShell>
  );
}
