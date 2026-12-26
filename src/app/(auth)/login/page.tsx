import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { PageShell } from "@/components/shell";
import { Button, buttonClass } from "@/components/ui";
import { safePath } from "@/lib/safe-path";
import { getUser } from "@/lib/server/auth";
import { logOut } from "../actions";

export const metadata: Metadata = { title: "Log in" };

const WORK = {
  captain: { href: "/captain", label: "Go to your team" },
  organizer: { href: "/console", label: "Open the match console" },
  admin: { href: "/admin", label: "Open admin" },
} as const;

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[]; problem?: string | string[] }> }) {
  const [user, query] = await Promise.all([getUser(), searchParams]);
  const next = safePath(typeof query.next === "string" ? query.next : null, "/login");

  if (!user) {
    return (
      <PageShell>
        <LoginForm next={next} google={process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "on"} linkProblem={query.problem === "link"} />
      </PageShell>
    );
  }
  const work = user.role === "viewer" ? null : WORK[user.role];
  return (
    <PageShell title="Your account" account={{ name: user.displayName || user.email, role: user.role }}>
      <p>You&apos;re logged in as {user.email}.</p>
      {!work && <p className="mt-2 max-w-prose text-dust">If you&apos;re a captain or an organizer, ask the admin to set up your account.</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        {work && <Link href={work.href} className={buttonClass("primary")}>{work.label}</Link>}
        {user.role === "admin" && <Link href="/console" className={buttonClass("quiet")}>Open the match console</Link>}
        <form action={logOut}><Button type="submit" variant="quiet">Log out</Button></form>
      </div>
    </PageShell>
  );
}
