import "server-only";
import { z } from "zod";

export const matchId = z.int().min(1).max(13);
export const teamId = z.int().min(1).max(6);
export const uuid = z.guid(); // any UUID version
export const instant = z.iso.datetime({ offset: true });
export const password = z.string().min(8).max(72);
