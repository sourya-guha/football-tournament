import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, Stadium } from "@/components/shell";
import { buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <PageShell className="pb-0!">
      <Stadium first className="py-16 md:py-20">
        <h1 className="headline text-title">That one went wide</h1>
        <p className="mt-4 max-w-prose">There is no page here. The link may be old, or a letter may be missing.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/" className={buttonClass("primary")}>See the live score</Link>
          <Link href="/matches" className={buttonClass("quiet")}>All matches</Link>
        </div>
      </Stadium>
    </PageShell>
  );
}
