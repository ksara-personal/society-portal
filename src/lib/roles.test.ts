import { describe, expect, it } from "vitest";
import { canManageUser, isAdminRole, isSuperAdmin, roleLabel } from "./roles";

describe("role helpers", () => {
  it("treats SUPER_ADMIN as an admin", () => {
    expect(isAdminRole("SUPER_ADMIN")).toBe(true);
    expect(isAdminRole("ADMIN")).toBe(true);
    expect(isAdminRole("RESIDENT")).toBe(false);
    expect(isAdminRole(undefined)).toBe(false);
    expect(isSuperAdmin("ADMIN")).toBe(false);
  });

  it("lets only a super admin manage a super admin", () => {
    expect(canManageUser("ADMIN", "SUPER_ADMIN")).toBe(false);
    expect(canManageUser("SUPER_ADMIN", "SUPER_ADMIN")).toBe(true);
  });

  it("lets admins and super admins manage admins and residents", () => {
    for (const actor of ["ADMIN", "SUPER_ADMIN"]) {
      expect(canManageUser(actor, "ADMIN")).toBe(true);
      expect(canManageUser(actor, "RESIDENT")).toBe(true);
    }
    expect(canManageUser("RESIDENT", "RESIDENT")).toBe(false);
  });

  it("labels roles", () => {
    expect(roleLabel("SUPER_ADMIN")).toBe("Super Admin");
    expect(roleLabel("ADMIN")).toBe("Admin");
    expect(roleLabel("RESIDENT")).toBe("Resident");
  });
});
