// Types only: nothing from src/lib/server may run in the browser.
import type { CaptainCheck, SiteHealth, VisitSummary } from "@/lib/server/visits";
export type { ServerResult } from "@/lib/server/errors";
export type { SiteHealth, VisitSummary };

/** Times are already written out in Indian time. */
export type CaptainRow = CaptainCheck & { seen: string | null };
export type HealthRow = Omit<SiteHealth, "lastBackupAt" | "lastEventAt"> & { lastBackup: string | null; lastEvent: string | null };
export type VisitRows = Omit<VisitSummary, "pages"> & { pages: { path: string; label: string; views: number }[] };
