import { supabase } from "@/integrations/supabase/client";
import { resolveEffectiveRoles } from "@/lib/role-resolution";
import type { Session, User } from "@supabase/supabase-js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

interface AdminAuthContextType {
  user: User | null;
  session: Session | null;
  isAdmin: boolean;
  isSalesman: boolean;
  isStaff: boolean;
  userRoles: string[];
  primaryRole: string | null;
  loading: boolean;
  rolesLoading: boolean;
  hasRole: (roleName: string) => boolean;
  hasAnyRole: (roles: string[]) => boolean;
  refreshRoles: () => Promise<void>;
  signIn: (
    email: string,
    password: string,
  ) => Promise<{ error: string | null; roles?: string[] }>;
  signUp: (
    email: string,
    password: string,
  ) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(
  undefined,
);

// Cache roles in storage for instant zero-lag authentication state
const getCachedRoles = (userId?: string): string[] => {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(`admin_roles_${userId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const setCachedRoles = (userId: string, roles: string[]) => {
  try {
    localStorage.setItem(`admin_roles_${userId}`, JSON.stringify(roles));
  } catch {}
};

// In-flight deduplication to avoid duplicate network fetches
const inFlightRolePromises = new Map<string, Promise<string[]>>();

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [rolesLoading, setRolesLoading] = useState(false);

  const fetchUserRoles = useCallback(
    async (userId: string, userObj?: User | null): Promise<string[]> => {
      if (!userId) return [];

      // Check if already in flight for this user
      if (inFlightRolePromises.has(userId)) {
        return inFlightRolePromises.get(userId)!;
      }

      const promise = (async () => {
        try {
          const dbRoles: string[] = [];

          // 1. Authoritative SECURITY DEFINER RPC (bypasses erp_user_roles Admin-only RLS)
          try {
            const { data: rpcRoles, error: rpcErr } = await supabase.rpc("get_my_roles");
            if (!rpcErr && Array.isArray(rpcRoles) && rpcRoles.length > 0) {
              for (const row of rpcRoles as any[]) {
                const roleName = typeof row === "string" ? row : row?.role_name;
                if (roleName) dbRoles.push(roleName);
              }
            }
          } catch {
            // Fallback below if RPC is unavailable
          }

          // 2. Direct query to erp_user_roles (works for Admin or when read-own policy is active)
          if (dbRoles.length === 0) {
            try {
              const { data: erpRolesData } = await supabase
                .from("erp_user_roles")
                .select("role_id, erp_roles(name)")
                .eq("user_id", userId);

              if (erpRolesData && erpRolesData.length > 0) {
                for (const item of erpRolesData as any[]) {
                  const roleName = item.erp_roles?.name;
                  if (roleName) dbRoles.push(roleName);
                }
              }
            } catch (err) {
              console.warn("Could not query erp_user_roles directly, trying has_role RPC:", err);
            }
          }

          // 3. RPC has_role checks when erp_user_roles direct select was blocked by RLS
          if (dbRoles.length === 0) {
            const candidateRoles = [
              "Admin",
              "Salesman",
              "Sales",
              "Cashier",
              "WarehouseManager",
              "Accountant",
              "Purchasing",
            ];
            const checks = await Promise.all(
              candidateRoles.map(async (roleName) => {
                try {
                  const { data: matched } = await supabase.rpc("has_role", {
                    role_name: roleName,
                  });
                  return matched ? roleName : null;
                } catch {
                  return null;
                }
              }),
            );
            for (const matchedRole of checks) {
              if (matchedRole) dbRoles.push(matchedRole);
            }
          }

          // 4. Fallback metadata / active erp_users ONLY when DB has no assigned roles
          const metaRole =
            userObj?.user_metadata?.role ||
            userObj?.app_metadata?.role ||
            userObj?.user_metadata?.role_name ||
            null;

          let hasActiveErpUser = false;
          if (dbRoles.length === 0 && !metaRole) {
            try {
              const { data: erpUser } = await supabase
                .from("erp_users")
                .select("id, is_active")
                .eq("id", userId)
                .maybeSingle();

              if (erpUser && erpUser.is_active !== false) {
                hasActiveErpUser = true;
              }
            } catch {
              // ignore
            }
          }

          const resolved = resolveEffectiveRoles({
            dbRoles,
            metaRole: metaRole ? String(metaRole) : null,
            hasActiveErpUser,
          });

          if (resolved.length > 0) {
            setCachedRoles(userId, resolved);
          } else {
            try {
              localStorage.removeItem(`admin_roles_${userId}`);
            } catch {}
          }
          return resolved;
        } catch (e) {
          console.error("Error fetching user roles:", e);
          return getCachedRoles(userId);
        } finally {
          inFlightRolePromises.delete(userId);
        }
      })();

      inFlightRolePromises.set(userId, promise);
      return promise;
    },
    [],
  );

  const refreshRoles = useCallback(async () => {
    if (user?.id) {
      setRolesLoading(true);
      const roles = await fetchUserRoles(user.id, user);
      setUserRoles(roles);
      setRolesLoading(false);
    } else {
      setUserRoles([]);
      setRolesLoading(false);
    }
  }, [user, fetchUserRoles]);

  useEffect(() => {
    // Safety timeout - never stay loading forever
    const timeout = setTimeout(() => {
      setLoading(false);
      setRolesLoading(false);
    }, 2500);

    let isMounted = true;

    // Handle session resolution helper
    const handleSession = async (session: Session | null) => {
      if (!isMounted) return;
      setSession(session);
      setUser(session?.user ?? null);

      if (session?.user) {
        // Hydrate from cache immediately to prevent loading flicker
        const cached = getCachedRoles(session.user.id);
        if (cached.length > 0 && isMounted) {
          setUserRoles(cached);
          setLoading(false);
        }

        // Verify and refresh roles
        setRolesLoading(true);
        const roles = await fetchUserRoles(session.user.id, session.user);
        if (isMounted) {
          setUserRoles(roles);
          setRolesLoading(false);
          setLoading(false);
        }
      } else {
        if (isMounted) {
          setUserRoles([]);
          setRolesLoading(false);
          setLoading(false);
        }
      }
    };

    // Set up auth listener
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      handleSession(session);
    });

    // Also check initial session once
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        handleSession(session);
      })
      .catch(() => {
        if (isMounted) {
          setLoading(false);
          setRolesLoading(false);
        }
      });

    return () => {
      isMounted = false;
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, [fetchUserRoles]);

  const hasRole = useCallback(
    (roleName: string): boolean => {
      const lowerTarget = roleName.toLowerCase();
      // Admin has override capability for all roles
      if (userRoles.some((r) => r.toLowerCase() === "admin")) return true;

      // Handle Sales / Salesman synonym
      if (lowerTarget === "sales" || lowerTarget === "salesman") {
        return userRoles.some(
          (r) => r.toLowerCase() === "sales" || r.toLowerCase() === "salesman",
        );
      }

      return userRoles.some((r) => r.toLowerCase() === lowerTarget);
    },
    [userRoles],
  );

  const hasAnyRole = useCallback(
    (roles: string[]): boolean => {
      return roles.some((role) => hasRole(role));
    },
    [hasRole],
  );

  const isAdmin = userRoles.some((r) => r.toLowerCase() === "admin");
  const isSalesman =
    isAdmin ||
    userRoles.some(
      (r) => r.toLowerCase() === "sales" || r.toLowerCase() === "salesman",
    );
  const isStaff =
    userRoles.length > 0 &&
    userRoles.some((r) =>
      [
        "admin",
        "sales",
        "salesman",
        "cashier",
        "warehousemanager",
        "accountant",
        "purchasing",
        "staff",
      ].includes(r.toLowerCase()),
    );

  const primaryRole = (() => {
    if (isAdmin) return "Admin";
    if (userRoles.some((r) => r.toLowerCase() === "sales" || r.toLowerCase() === "salesman")) return "Salesman";
    if (userRoles.some((r) => r.toLowerCase() === "accountant")) return "Accountant";
    if (userRoles.some((r) => r.toLowerCase() === "warehousemanager")) return "Warehouse Manager";
    if (userRoles.some((r) => r.toLowerCase() === "purchasing")) return "Purchasing";
    if (userRoles.some((r) => r.toLowerCase() === "cashier")) return "Cashier";
    return userRoles[0] || null;
  })();

  const signIn = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      setRolesLoading(true);
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        setLoading(false);
        setRolesLoading(false);
        return { error: error.message, roles: [] };
      }
      if (data?.user) {
        const roles = await fetchUserRoles(data.user.id, data.user);
        setUserRoles(roles);
        setUser(data.user);
        setSession(data.session);
        setLoading(false);
        setRolesLoading(false);
        return { error: null, roles };
      }
      setLoading(false);
      setRolesLoading(false);
      return { error: null, roles: [] };
    },
    [fetchUserRoles],
  );

  const signUp = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: error.message };
    // Auto-assign admin role to first user
    if (data.user) {
      const { data: adminRole } = await supabase
        .from("erp_roles")
        .select("id")
        .ilike("name", "admin")
        .maybeSingle();

      if (adminRole) {
        const { count } = await supabase
          .from("erp_user_roles")
          .select("*", { count: "exact", head: true })
          .eq("role_id", adminRole.id);

        if (count === 0) {
          await supabase
            .from("erp_user_roles")
            .insert({ user_id: data.user.id, role_id: adminRole.id } as any);
          setUserRoles(["Admin"]);
        }
      }
    }
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    if (user?.id) {
      try {
        localStorage.removeItem(`admin_roles_${user.id}`);
      } catch {}
    }
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setUserRoles([]);
  }, [user]);

  return (
    <AdminAuthContext.Provider
      value={{
        user,
        session,
        isAdmin,
        isSalesman,
        isStaff,
        userRoles,
        primaryRole,
        loading,
        rolesLoading,
        hasRole,
        hasAnyRole,
        refreshRoles,
        signIn,
        signUp,
        signOut,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = () => {
  const ctx = useContext(AdminAuthContext);
  if (!ctx)
    throw new Error("useAdminAuth must be used within AdminAuthProvider");
  return ctx;
};
