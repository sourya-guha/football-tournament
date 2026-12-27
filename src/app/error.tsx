"use client";

import { useEffect } from "react";
import { PageShell } from "@/components/shell";
import { Button } from "@/components/ui";

/** Shown when a page fails to load, for example because the database is unreachable. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <PageShell title="This page didn't load">
      <p className="max-w-prose">Something went wrong on our side. The match goes on, so try again in a moment.</p>
      <Button className="mt-6" onClick={retry}>Try again</Button>
    </PageShell>
  );
}
