// Edge-safe role helpers (no Prisma import) so middleware can use them too.
//
// SUPER_ADMIN has every ADMIN permission and is immune to admin actions. It is
// granted and revoked only in the database (see the add_super_admin_role
// migration); no code path in the app writes it.

import type { Role } from "@prisma/client";

export const ADMIN_ROLES: Role[] = ["ADMIN", "SUPER_ADMIN"];

export function isAdminRole(role: string | null | undefined): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

export function isSuperAdmin(role: string | null | undefined): boolean {
  return role === "SUPER_ADMIN";
}

/**
 * Whether `actorRole` may change another user's account (edit, deactivate,
 * reset password, promote/demote). Only a super admin may touch a super admin.
 */
export function canManageUser(
  actorRole: string | null | undefined,
  targetRole: string | null | undefined
): boolean {
  if (!isAdminRole(actorRole)) return false;
  if (isSuperAdmin(targetRole)) return isSuperAdmin(actorRole);
  return true;
}

export function roleLabel(role: string | null | undefined): string {
  if (role === "SUPER_ADMIN") return "Super Admin";
  if (role === "ADMIN") return "Admin";
  return "Resident";
}
