import { describe, expect, it } from "vitest";
import {
  getStaffPostLoginRoute,
  resolveEffectiveRoles,
} from "@/lib/role-resolution";

describe("role resolution and post-login routing", () => {
  it("ignores stale user_metadata Admin role when DB role was changed to Salesman", () => {
    const roles = resolveEffectiveRoles({
      dbRoles: ["Salesman"],
      metaRole: "admin",
      hasActiveErpUser: true,
    });

    expect(roles).toEqual(["Salesman"]);
    expect(getStaffPostLoginRoute(roles)).toBe("/salesman/dashboard");
  });

  it("normalizes legacy Sales role to Salesman and routes to salesman dashboard", () => {
    const roles = resolveEffectiveRoles({
      dbRoles: ["Sales"],
      metaRole: "Admin",
    });

    expect(roles).toEqual(["Salesman"]);
    expect(getStaffPostLoginRoute(roles)).toBe("/salesman/dashboard");
  });

  it("routes Admin users to /admin even when Salesman is also present", () => {
    const roles = resolveEffectiveRoles({
      dbRoles: ["Admin", "Salesman"],
    });

    expect(getStaffPostLoginRoute(roles)).toBe("/admin");
  });

  it("falls back to metadata only when DB has no assigned roles", () => {
    const roles = resolveEffectiveRoles({
      dbRoles: [],
      metaRole: "salesman",
    });

    expect(roles).toEqual(["Salesman"]);
    expect(getStaffPostLoginRoute(roles)).toBe("/salesman/dashboard");
  });

  it("routes Cashier-only staff to /admin/pos", () => {
    const roles = resolveEffectiveRoles({
      dbRoles: ["Cashier"],
    });

    expect(getStaffPostLoginRoute(roles)).toBe("/admin/pos");
  });
});
