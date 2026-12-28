const DONE_KEY = "bbc-backups-downloaded";

/** Matches already downloaded on this device, with the time they finished, so a corrected ending downloads again. */
function downloaded(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(DONE_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
}

/** Saves a full copy of the tournament in this device's Downloads folder. False if it could not be fetched. */
export async function downloadBackup(match: { id: number; finishedAt: string | null }): Promise<boolean | "already"> {
  const key = `${match.id}@${match.finishedAt}`;
  if (downloaded().includes(key)) return "already";
  try {
    const response = await fetch("/console/knockouts/export?kind=backup", { cache: "no-store", signal: AbortSignal.timeout(30_000) });
    if (!response.ok) return false;
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = `bbc-after-match-${match.id}-${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }).replace(":", "")}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch {
    return false;
  }
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify([...downloaded(), key].slice(-50)));
  } catch {
    // Then the worst that happens is a second copy.
  }
  return true;
}
