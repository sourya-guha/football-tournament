import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/shell";
import { buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <PageShell title="That one went wide">
      <p className="max-w-prose">There is no page here. The link may be old, or a letter may be missing.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/" className={buttonClass("primary")}>See the live score</Link>
        <Link href="/matches" className={buttonClass("quiet")}>All matches</Link>
      </div>
    </PageShell>
  );
}
