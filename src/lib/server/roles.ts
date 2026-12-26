import "server-only";
import type { Role } from "@/lib/types";
import { AuthError } from "./errors";

export interface AppUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  teamId: number | null;
}

/** Admins can do everything an organizer can. */
export function hasRole(user: AppUser | null, ...roles: Role[]): user is AppUser {
  return !!user && (roles.includes(user.role) || (user.role === "admin" && roles.includes("organizer")));
}

export function assertRole(user: AppUser | null, ...roles: Role[]): asserts user is AppUser {
  if (!user) throw new AuthError("not_signed_in");
  if (!hasRole(user, ...roles)) throw new AuthError("not_allowed");
}
