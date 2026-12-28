"use client";

import { useEffect } from "react";
import { PageShell, Stadium } from "@/components/shell";
import { Button } from "@/components/ui";

/** Shown when a page fails to load, for example because the database is unreachable. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <PageShell className="pb-0!">
      <Stadium first className="py-16 md:py-20">
        <h1 className="headline text-title">This page didn&apos;t load</h1>
        <p className="mt-4 max-w-prose">Something went wrong on our side. The match goes on, so try again in a moment.</p>
        <Button className="mt-6" onClick={retry}>Try again</Button>
      </Stadium>
    </PageShell>
  );
}
