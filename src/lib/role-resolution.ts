export function normalizeRoleName(role: string): string {
  const lower = String(role || "").trim().toLowerCase();
  if (lower === "admin") return "Admin";
  if (lower === "sales" || lower === "salesman") return "Salesman";
  if (lower === "cashier") return "Cashier";
  if (lower === "accountant") return "Accountant";
  if (lower === "warehousemanager" || lower === "warehouse manager") {
    return "WarehouseManager";
  }
  if (lower === "purchasing") return "Purchasing";
  return String(role || "").trim();
}

export function normalizeRoleList(roles: string[]): string[] {
  const set = new Set<string>();
  for (const r of roles) {
    const norm = normalizeRoleName(r);
    if (norm) set.add(norm);
  }
  return Array.from(set);
}

/**
 * Resolves effective user roles with strict precedence:
 * 1. Authoritative database roles (`erp_user_roles` / `get_my_roles` / `has_role` RPC)
 * 2. Auth `user_metadata` / `app_metadata` fallback ONLY when DB has no assigned roles
 * 3. Active `erp_users` fallback as Salesman ONLY when both DB roles and metadata are empty
 */
export function resolveEffectiveRoles(params: {
  dbRoles: string[];
  metaRole?: string | null;
  hasActiveErpUser?: boolean;
}): string[] {
  const normalizedDb = normalizeRoleList(params.dbRoles);
  if (normalizedDb.length > 0) {
    return normalizedDb;
  }

  if (params.metaRole) {
    const normalizedMeta = normalizeRoleList([params.metaRole]);
    if (normalizedMeta.length > 0) {
      return normalizedMeta;
    }
  }

  if (params.hasActiveErpUser) {
    return ["Salesman"];
  }

  return [];
}

export function getStaffPostLoginRoute(roles: string[]): string {
  const normalized = normalizeRoleList(roles);
  const isAdmin = normalized.includes("Admin");
  const isSalesman = normalized.includes("Salesman");
  const isCashier = normalized.includes("Cashier");

  if (isSalesman && !isAdmin) {
    return "/salesman/dashboard";
  }
  if (isCashier && !isAdmin && !isSalesman) {
    return "/admin/pos";
  }
  return "/admin";
}
