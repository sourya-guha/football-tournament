import type { AwardKind } from "@/lib/types";
import { CUPS, MEDAL, TROPHIES, type AwardInfo } from "../awards/kinds";

const ALL = [...CUPS, ...TROPHIES, MEDAL];

export const trophyHref = (kind: AwardKind) => `/awards/${kind}`;

/** The trophy with this address and the ones beside it, going round. Undefined if there is no such trophy. */
export function findTrophy(address: string): { info: AwardInfo; previous: AwardInfo; next: AwardInfo } | undefined {
  const at = ALL.findIndex((a) => a.kind === address);
  if (at < 0) return undefined;
  return { info: ALL[at]!, previous: ALL.at(at - 1)!, next: ALL[(at + 1) % ALL.length]! };
}
