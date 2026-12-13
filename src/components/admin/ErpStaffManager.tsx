import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { createClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import {
  Shield,
  Plus,
  Search,
  Phone,
  Mail,
  User as UserIcon,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface ErpStaffUser {
  id: string;
  email: string | null;
  full_name: string | null;
  phone?: string | null;
  is_active: boolean | null;
  created_at: string | null;
  roles: { id: string; name: string }[];
}

interface ErpRole {
  id: string;
  name: string;
}

export const ErpStaffManager = () => {
  const queryClient = useQueryClient();
  const { user: currentUser, refreshRoles } = useAdminAuth();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "salesman" | "admin" | "other">("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [modalTab, setModalTab] = useState<"new" | "existing">("new");

  const [newStaffData, setNewStaffData] = useState({
    full_name: "",
    phone: "",
    email: "",
    password: "",
    role_name: "Salesman",
  });

  const [existingUserSelection, setExistingUserSelection] = useState({
    userId: "",
    role_name: "Salesman",
  });

  // 1. Fetch available ERP roles
  const { data: roles = [] } = useQuery<ErpRole[]>({
    queryKey: ["erp_roles_list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("erp_roles")
        .select("id, name")
        .order("name", { ascending: true });

      if (error || !data || data.length === 0) {
        return [
          { id: "1", name: "Admin" },
          { id: "2", name: "Salesman" },
          { id: "3", name: "Accountant" },
          { id: "4", name: "WarehouseManager" },
          { id: "5", name: "Cashier" },
        ];
      }
      return data as ErpRole[];
    },
  });

  // 2. Fetch existing registered dealers / users for assignment
  const { data: existingAccounts = [] } = useQuery({
    queryKey: ["all_existing_accounts_for_roles"],
    queryFn: async () => {
      try {
        const { data: dealersData } = await supabase
          .from("dealers")
          .select("id, email, full_name, phone");

        return (dealersData || []).map((d) => ({
          id: d.id,
          name: d.full_name || "Unnamed",
          identifier: d.phone || d.email || d.id,
        }));
      } catch {
        return [];
      }
    },
  });

  // 3. Fetch ERP Staff users with their roles
  const {
    data: staffList = [],
    isLoading,
    refetch,
  } = useQuery<ErpStaffUser[]>({
    queryKey: ["erp_staff_users"],
    queryFn: async () => {
      try {
        const { data: erpUsersData } = await supabase
          .from("erp_users")
          .select("*")
          .order("created_at", { ascending: false });

        const { data: userRolesData } = await supabase
          .from("erp_user_roles")
          .select("user_id, role_id, erp_roles(id, name)");

        const rolesByUserId = new Map<string, { id: string; name: string }[]>();
        if (userRolesData) {
          for (const item of userRolesData as any[]) {
            const current = rolesByUserId.get(item.user_id) || [];
            if (item.erp_roles) {
              current.push({
                id: item.erp_roles.id,
                name: item.erp_roles.name,
              });
            }
            rolesByUserId.set(item.user_id, current);
          }
        }

        if (erpUsersData && erpUsersData.length > 0) {
          return erpUsersData.map((u) => {
            const rawEmail = u.email || "";
            const isPhoneAuth = rawEmail.endsWith("@staff.local") || rawEmail.endsWith("@dealer.local");
            const phone = isPhoneAuth ? rawEmail.split("@")[0] : null;

            return {
              id: u.id,
              email: isPhoneAuth ? null : u.email,
              phone: phone,
              full_name: u.full_name,
              is_active: u.is_active ?? true,
              created_at: u.created_at,
              roles: rolesByUserId.get(u.id) || [],
            };
          });
        }

        return [];
      } catch (err) {
        console.error("Error fetching staff list:", err);
        return [];
      }
    },
  });

  // 4. Mutation to assign or change role
  const updateRoleMutation = useMutation({
    mutationFn: async ({
      userId,
      roleId,
    }: {
      userId: string;
      roleId: string;
    }) => {
      // Try atomic RPC first (updates both erp_user_roles and auth.users metadata)
      const { data: rpcData, error: rpcErr } = await supabase.rpc(
        "admin_update_staff_role",
        {
          p_user_id: userId,
          p_role_id: roleId,
        },
      );

      if (!rpcErr && rpcData?.success) {
        return userId;
      }

      // Fallback: update erp_user_roles directly, checking both delete and insert errors
      const { error: delError } = await supabase
        .from("erp_user_roles")
        .delete()
        .eq("user_id", userId);
      if (delError) throw delError;

      const { error } = await supabase
        .from("erp_user_roles")
        .insert({ user_id: userId, role_id: roleId });

      if (error) throw error;
      return userId;
    },
    onSuccess: async (updatedUserId) => {
      try {
        localStorage.removeItem(`admin_roles_${updatedUserId}`);
      } catch {}
      if (updatedUserId === currentUser?.id) {
        await refreshRoles();
      }
      toast.success("Staff role updated successfully");
      queryClient.invalidateQueries({ queryKey: ["erp_staff_users"] });
      queryClient.invalidateQueries({ queryKey: ["field_marketers_list"] });
      refetch();
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to update role");
    },
  });

  // 5. Assign role to existing user
  const assignExistingUserMutation = useMutation({
    mutationFn: async ({
      userId,
      roleName,
    }: {
      userId: string;
      roleName: string;
    }) => {
      const selectedAccount = existingAccounts.find((a) => a.id === userId);
      if (!selectedAccount) throw new Error("Please select an existing account");

      await supabase.from("erp_users").upsert({
        id: selectedAccount.id,
        email: selectedAccount.identifier.includes("@")
          ? selectedAccount.identifier
          : `${selectedAccount.identifier}@dealer.local`,
        full_name: selectedAccount.name,
        is_active: true,
      });

      const targetRole = roles.find(
        (r) =>
          r.name.toLowerCase() === roleName.toLowerCase() ||
          (roleName.toLowerCase() === "salesman" &&
            r.name.toLowerCase() === "sales"),
      );

      if (!targetRole) throw new Error("Selected role not found");

      await supabase.from("erp_user_roles").delete().eq("user_id", userId);
      const { error } = await supabase.from("erp_user_roles").insert({
        user_id: userId,
        role_id: targetRole.id,
      });

      if (error) throw error;
      return selectedAccount;
    },
    onSuccess: (acc) => {
      toast.success(`Assigned role to ${acc.name}!`);
      setIsCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ["erp_staff_users"] });
      refetch();
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to assign role");
    },
  });

  // 6. Create new staff member with Mobile Number
  const createStaffMutation = useMutation({
    mutationFn: async (formData: typeof newStaffData) => {
      const cleanPhone = formData.phone.trim().replace(/\s+/g, "").replace(/-/g, "");
      if (!cleanPhone && !formData.email.trim()) {
        throw new Error("Please provide a mobile number or email address");
      }

      // If mobile number is provided, use cleanPhone@staff.local as the login email
      const authEmail = cleanPhone
        ? `${cleanPhone}@staff.local`
        : formData.email.trim().toLowerCase();

      const fullName = formData.full_name.trim();
      const password = formData.password.trim();
      const roleName = formData.role_name;

      // Check if user is already in erp_users
      const { data: existingUser } = await supabase
        .from("erp_users")
        .select("id")
        .eq("email", authEmail)
        .maybeSingle();

      if (existingUser) {
        const targetRole = roles.find(
          (r) =>
            r.name.toLowerCase() === roleName.toLowerCase() ||
            (roleName.toLowerCase() === "salesman" &&
              r.name.toLowerCase() === "sales"),
        );
        if (targetRole) {
          await supabase.from("erp_user_roles").delete().eq("user_id", existingUser.id);
          await supabase.from("erp_user_roles").insert({
            user_id: existingUser.id,
            role_id: targetRole.id,
          });
        }
        return { success: true };
      }

      // 1. Try direct Postgres RPC function first (bypasses Supabase SMTP & rate limits)
      try {
        const { data: rpcData, error: rpcError } = await supabase.rpc(
          "admin_create_staff_user",
          {
            p_email: authEmail,
            p_password: password,
            p_full_name: fullName,
            p_role_name: roleName,
          }
        );

        if (!rpcError && rpcData?.success) {
          return rpcData;
        }
      } catch {
        // Fall back to client-side auth.signUp if RPC function is not installed yet
      }

      // 2. Fallback: Create user using client-side auth.signUp
      const supabaseUrl =
        import.meta.env.VITE_SUPABASE_URL || "https://placeholder.supabase.co";
      const supabaseKey =
        import.meta.env.VITE_SUPABASE_ANON_KEY ||
        import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
        "placeholder-key";

      const tempClient = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: authData, error: authError } = await tempClient.auth.signUp({
        email: authEmail,
        password: password,
        options: {
          data: {
            full_name: fullName,
            phone: cleanPhone,
            role: roleName.toLowerCase(),
          },
        },
      });

      if (authError) {
        if (
          authError.message?.toLowerCase().includes("rate limit") ||
          authError.status === 429
        ) {
          throw new Error(
            "Supabase email rate limit reached. To allow instant staff accounts without emails, please turn OFF 'Confirm email' in Supabase Dashboard (Auth -> Providers -> Email) or run the SQL migration."
          );
        }
        throw new Error(authError.message);
      }

      if (!authData?.user) {
        throw new Error(
          "Could not create account. Please ensure 'Confirm email' is turned OFF in Supabase Auth settings.",
        );
      }

      const newUserId = authData.user.id;

      // Upsert into erp_users
      await supabase.from("erp_users").upsert({
        id: newUserId,
        email: authEmail,
        full_name: fullName,
        is_active: true,
      });

      // Assign role in erp_user_roles
      const targetRole = roles.find(
        (r) =>
          r.name.toLowerCase() === roleName.toLowerCase() ||
          (roleName.toLowerCase() === "salesman" &&
            r.name.toLowerCase() === "sales"),
      );

      if (targetRole) {
        await supabase.from("erp_user_roles").upsert({
          user_id: newUserId,
          role_id: targetRole.id,
        });
      }

      return authData;
    },
    onSuccess: () => {
      toast.success("Staff account created successfully!");
      setIsCreateOpen(false);
      setNewStaffData({
        full_name: "",
        phone: "",
        email: "",
        password: "",
        role_name: "Salesman",
      });
      queryClient.invalidateQueries({ queryKey: ["erp_staff_users"] });
      refetch();
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to create staff member");
    },
  });

  const staffStats = {
    total: staffList.length,
    salesmen: staffList.filter((s) =>
      s.roles.some((r) => ["sales", "salesman"].includes(r.name.toLowerCase())),
    ).length,
    admins: staffList.filter((s) =>
      s.roles.some((r) => r.name.toLowerCase() === "admin"),
    ).length,
    active: staffList.filter((s) => s.is_active !== false).length,
  };

  const filteredStaff = staffList.filter((s) => {
    if (roleFilter === "salesman") {
      const hasSales = s.roles.some((r) =>
        ["sales", "salesman"].includes(r.name.toLowerCase()),
      );
      if (!hasSales) return false;
    } else if (roleFilter === "admin") {
      if (!s.roles.some((r) => r.name.toLowerCase() === "admin")) return false;
    } else if (roleFilter === "other") {
      const isSalesOrAdmin = s.roles.some((r) =>
        ["admin", "sales", "salesman"].includes(r.name.toLowerCase()),
      );
      if (isSalesOrAdmin) return false;
    }

    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      s.full_name?.toLowerCase().includes(term) ||
      (s.phone && s.phone.includes(term)) ||
      (s.email && s.email.toLowerCase().includes(term)) ||
      s.roles.some((r) => r.name.toLowerCase().includes(term))
    );
  });

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200/80">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900 leading-tight">
              ERP Staff &amp; Role Permissions
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Create staff accounts with mobile login IDs and control portal access roles
            </p>
          </div>
        </div>

        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="h-9 px-4 gap-1.5 text-xs font-semibold rounded-lg shrink-0">
              <Plus className="w-4 h-4" />
              Add Staff Member
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg rounded-xl">
            <DialogHeader>
              <DialogTitle className="text-lg font-semibold text-slate-900">
                Add ERP Staff Member
              </DialogTitle>
            </DialogHeader>

            <Tabs
              value={modalTab}
              onValueChange={(val) => setModalTab(val as "new" | "existing")}
              className="mt-2"
            >
              <TabsList className="grid grid-cols-2 mb-4">
                <TabsTrigger value="new">Create New Account</TabsTrigger>
                <TabsTrigger value="existing">Assign Existing User</TabsTrigger>
              </TabsList>

              <TabsContent value="new">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    createStaffMutation.mutate(newStaffData);
                  }}
                  className="space-y-4"
                >
                  <div>
                    <Label htmlFor="full_name">Full Name *</Label>
                    <Input
                      id="full_name"
                      required
                      value={newStaffData.full_name}
                      onChange={(e) =>
                        setNewStaffData({ ...newStaffData, full_name: e.target.value })
                      }
                      placeholder="e.g. Md. Rahim"
                    />
                  </div>

                  <div>
                    <Label htmlFor="staff_phone">Mobile Number (Login ID) *</Label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="staff_phone"
                        type="tel"
                        required
                        value={newStaffData.phone}
                        onChange={(e) =>
                          setNewStaffData({ ...newStaffData, phone: e.target.value })
                        }
                        placeholder="e.g. 01712345678"
                        className="pl-10"
                      />
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Staff will use this mobile number to log into the ERP.
                    </p>
                  </div>

                  <div>
                    <Label htmlFor="staff_password">Login Password *</Label>
                    <Input
                      id="staff_password"
                      type="password"
                      required
                      minLength={6}
                      value={newStaffData.password}
                      onChange={(e) =>
                        setNewStaffData({ ...newStaffData, password: e.target.value })
                      }
                      placeholder="Min 6 characters (e.g. 123456)"
                    />
                  </div>

                  <div>
                    <Label htmlFor="staff_role">Assign Role *</Label>
                    <Select
                      value={newStaffData.role_name}
                      onValueChange={(val) =>
                        setNewStaffData({ ...newStaffData, role_name: val })
                      }
                    >
                      <SelectTrigger id="staff_role">
                        <SelectValue placeholder="Select Role" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Salesman">Salesman (POS & Sales Orders)</SelectItem>
                        <SelectItem value="Admin">Administrator (Full Access)</SelectItem>
                        <SelectItem value="Accountant">Accountant (Financials & Reports)</SelectItem>
                        <SelectItem value="WarehouseManager">Warehouse Manager (Stock & Logistics)</SelectItem>
                        <SelectItem value="Cashier">Cashier (POS Counter Only)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="pt-2">
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={createStaffMutation.isPending}
                    >
                      {createStaffMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      ) : null}
                      Create Staff Account
                    </Button>
                  </div>
                </form>
              </TabsContent>

              <TabsContent value="existing">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!existingUserSelection.userId) {
                      toast.error("Please choose a user first");
                      return;
                    }
                    assignExistingUserMutation.mutate({
                      userId: existingUserSelection.userId,
                      roleName: existingUserSelection.role_name,
                    });
                  }}
                  className="space-y-4"
                >
                  <div>
                    <Label htmlFor="existing_user">Select User / Dealer *</Label>
                    <Select
                      value={existingUserSelection.userId}
                      onValueChange={(val) =>
                        setExistingUserSelection({
                          ...existingUserSelection,
                          userId: val,
                        })
                      }
                    >
                      <SelectTrigger id="existing_user">
                        <SelectValue placeholder="Choose an existing account" />
                      </SelectTrigger>
                      <SelectContent>
                        {existingAccounts.map((acc) => (
                          <SelectItem key={acc.id} value={acc.id}>
                            {acc.name} ({acc.identifier})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-1">
                      Promote any registered dealer or user to staff with an assigned role.
                    </p>
                  </div>

                  <div>
                    <Label htmlFor="existing_role">Assign Role *</Label>
                    <Select
                      value={existingUserSelection.role_name}
                      onValueChange={(val) =>
                        setExistingUserSelection({
                          ...existingUserSelection,
                          role_name: val,
                        })
                      }
                    >
                      <SelectTrigger id="existing_role">
                        <SelectValue placeholder="Select Role" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Salesman">Salesman (POS & Sales Orders)</SelectItem>
                        <SelectItem value="Admin">Administrator (Full Access)</SelectItem>
                        <SelectItem value="Accountant">Accountant (Financials & Reports)</SelectItem>
                        <SelectItem value="WarehouseManager">Warehouse Manager (Stock & Logistics)</SelectItem>
                        <SelectItem value="Cashier">Cashier (POS Counter Only)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="pt-2">
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={assignExistingUserMutation.isPending}
                    >
                      {assignExistingUserMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      ) : null}
                      Assign Role to User
                    </Button>
                  </div>
                </form>
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200/80 p-4">
          <div className="text-xs font-medium text-slate-500">Total staff</div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900 mt-1">
            {staffStats.total}
          </div>
          <div className="text-xs text-slate-400 mt-0.5">Registered accounts</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 p-4">
          <div className="text-xs font-medium text-slate-500">Sales representatives</div>
          <div className="text-2xl font-semibold tabular-nums text-emerald-700 mt-1">
            {staffStats.salesmen}
          </div>
          <div className="text-xs text-slate-400 mt-0.5">Field portal access</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 p-4">
          <div className="text-xs font-medium text-slate-500">Administrators</div>
          <div className="text-2xl font-semibold tabular-nums text-blue-700 mt-1">
            {staffStats.admins}
          </div>
          <div className="text-xs text-slate-400 mt-0.5">Full ERP access</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 p-4">
          <div className="text-xs font-medium text-slate-500">Active accounts</div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900 mt-1">
            {staffStats.active}
          </div>
          <div className="text-xs text-slate-400 mt-0.5">Enabled for login</div>
        </div>
      </div>

      {/* Search & Role Filters Toolbar */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, mobile, or role"
            className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 transition-colors"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: "all", label: `All (${staffList.length})` },
            { id: "salesman", label: `Salesman (${staffStats.salesmen})` },
            { id: "admin", label: `Admin (${staffStats.admins})` },
            { id: "other", label: "Operations" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                roleFilter === tab.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Staff Table */}
      {isLoading ? (
        <div className="py-12 bg-white border border-slate-200/80 rounded-xl flex justify-center items-center">
          <Loader2 className="w-5 h-5 animate-spin text-slate-500 mr-2" />
          <span className="text-sm text-slate-500">Loading staff members...</span>
        </div>
      ) : filteredStaff.length === 0 ? (
        <div className="text-center py-12 bg-white border border-slate-200/80 rounded-xl p-8">
          <UserIcon className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="font-semibold text-slate-900 text-base">No staff members found</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
            {search || roleFilter !== "all"
              ? "Try adjusting your search or role filter."
              : "Click Add Staff Member to create an account and assign an ERP role."}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-medium text-slate-500">
                <tr>
                  <th className="py-3 px-4">Staff member</th>
                  <th className="py-3 px-4">Mobile / Login ID</th>
                  <th className="py-3 px-4">Current role</th>
                  <th className="py-3 px-4">Change role</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStaff.map((staff) => {
                  const currentRoleName = staff.roles[0]?.name || "None";

                  return (
                    <tr key={staff.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-semibold shrink-0">
                            {(staff.full_name || "U").charAt(0).toUpperCase()}
                          </div>
                          <span className="font-medium text-slate-900">
                            {staff.full_name || "Unnamed Staff"}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {staff.phone ? (
                          <div className="flex items-center gap-1.5 text-xs font-mono font-medium text-slate-700 tabular-nums">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {staff.phone}
                          </div>
                        ) : staff.email ? (
                          <div className="flex items-center gap-1.5 text-xs text-slate-600">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            {staff.email}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {(staff.roles.length > 0 ? staff.roles : [{ id: "none", name: "None" }]).map((role) => {
                            const rName = role.name || "None";
                            const rSales = rName.toLowerCase() === "sales" || rName.toLowerCase() === "salesman";
                            const rAdmin = rName.toLowerCase() === "admin";
                            return (
                              <Badge
                                key={role.id}
                                variant="outline"
                                className={
                                  rAdmin
                                    ? "bg-blue-50 text-blue-700 border-blue-200 font-medium text-xs"
                                    : rSales
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 font-medium text-xs"
                                    : "bg-slate-100 text-slate-700 border-slate-200 font-medium text-xs"
                                }
                              >
                                {rSales ? "Salesman" : rName}
                              </Badge>
                            );
                          })}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="max-w-[190px]">
                          <Select
                            value={
                              staff.roles[0]?.id ||
                              roles.find(
                                (r) => r.name.toLowerCase() === currentRoleName.toLowerCase(),
                              )?.id ||
                              ""
                            }
                            disabled={updateRoleMutation.isPending}
                            onValueChange={(newRoleId) =>
                              updateRoleMutation.mutate({
                                userId: staff.id,
                                roleId: newRoleId,
                              })
                            }
                          >
                            <SelectTrigger className="h-8 text-xs bg-white border-slate-200">
                              <SelectValue placeholder="Select role" />
                            </SelectTrigger>
                            <SelectContent>
                              {roles.map((r) => (
                                <SelectItem key={r.id} value={r.id}>
                                  {r.name === "Sales" ? "Salesman" : r.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {staff.is_active !== false ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs text-rose-600 font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            Suspended
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default ErpStaffManager;
