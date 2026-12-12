import { cache } from "react";
import { auth } from "./auth";
import { prisma } from "./prisma";
import { isAdminRole, isSuperAdmin } from "./roles";

// The JWT carries the role from login time, so a demoted or deactivated user
// would keep their old access until they sign out. Re-read the parts that
// grant access from the database (once per request, thanks to `cache`).
export const getCurrentUser = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) return null;

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, isActive: true, approvalStatus: true, wing: true, flatNo: true },
  });
  if (!dbUser || !dbUser.isActive || dbUser.approvalStatus !== "APPROVED") return null;

  return {
    ...session.user,
    role: dbUser.role as string,
    wing: dbUser.wing,
    flatNo: dbUser.flatNo,
  };
});

export async function requireAuth() {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export async function requireAdmin() {
  const user = await requireAuth();
  if (!isAdminRole(user.role)) throw new Error("Forbidden");
  return user;
}

export async function requireSuperAdmin() {
  const user = await requireAuth();
  if (!isSuperAdmin(user.role)) throw new Error("Forbidden");
  return user;
}
