import { supabase } from "@/lib/supabase";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Phone,
  Search,
  Trash2,
  User as UserIcon,
  Plus,
  Loader2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { createClient } from "@supabase/supabase-js";
import { ErpStaffManager } from "@/components/admin/ErpStaffManager";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { Shield, Building2 } from "lucide-react";

interface DbUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  sponsored_details?: string;
  area?: string;
  license_number?: string;
  is_approved?: boolean;
  plain_password?: string;
  created_at: string;
}

const UsersManager = () => {
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"staff" | "dealers">("staff");
  const [approvalFilter, setApprovalFilter] = useState<"all" | "approved" | "pending">("all");
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newDealerData, setNewDealerData] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    license_number: "",
    area: "",
    sponsored_details: "",
  });

  const { data: users = [], isLoading, error } = useQuery({
    queryKey: ["dealers_list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("dealers")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) {
        console.error("Error fetching dealers list:", error);
        throw error;
      }
      return (data || []) as DbUser[];
    },
  });

  const updateRole = useMutation({
    mutationFn: async ({ id, role }: { id: string; role: string }) => {
      const { error } = await supabase
        .from("users")
        .update({ role })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users_list"] });
    },
  });

  const updateApproval = useMutation({
    mutationFn: async ({
      id,
      is_approved,
    }: {
      id: string;
      is_approved: boolean;
    }) => {
      const { error } = await supabase
        .from("dealers")
        .update({ is_approved })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dealers_list"] });
    },
  });

  const deleteDealer = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("dealers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dealers_list"] });
    },
  });

  const createDealerMutation = useMutation({
    mutationFn: async (data: typeof newDealerData) => {
      // Create a temporary client to prevent the admin from being logged out
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "https://placeholder.supabase.co";
      const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "placeholder-key";
      const tempClient = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      });

      let authEmail = data.email.trim();
      if (!authEmail) {
        if (data.phone.trim()) {
          authEmail = `${data.phone.trim()}@dealer.local`;
        } else {
          authEmail = `${data.full_name.replace(/\s+/g, "").toLowerCase()}_${Date.now()}@dealer.local`;
        }
      } else if (!authEmail.includes("@")) {
        authEmail = `${authEmail}@dealer.local`;
      }

      const { data: authData, error: authError } = await tempClient.auth.signUp({
        email: authEmail,
        password: data.password,
        options: {
          data: {
            full_name: data.full_name,
            phone: data.phone,
            role: "dealer",
            sponsored_details: data.sponsored_details,
            area: data.area,
            license_number: data.license_number,
            is_approved: true, // Auto approve when created by admin
            plain_password: data.password,
          },
        },
      });

      if (authError) throw authError;

      if (authData.user) {
        const { error: insertError } = await supabase.from("dealers").upsert({
          id: authData.user.id,
          full_name: data.full_name,
          email: authEmail,
          phone: data.phone,
          sponsored_details: data.sponsored_details,
          area: data.area,
          license_number: data.license_number,
          is_approved: true,
          plain_password: data.password,
        });

        if (insertError) throw insertError;
      }
      
      return authData;
    },
    onSuccess: () => {
      toast.success("Dealer created successfully");
      setIsCreateModalOpen(false);
      setNewDealerData({
        full_name: "",
        email: "",
        phone: "",
        password: "",
        license_number: "",
        area: "",
        sponsored_details: "",
      });
      queryClient.invalidateQueries({ queryKey: ["dealers_list"] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to create dealer");
    }
  });

  const handleRoleChange = async (id: string, newRole: string) => {
    try {
      await updateRole.mutateAsync({ id, role: newRole });
      toast.success(`User role updated to ${newRole}`);
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, "Failed to update user role."));
    }
  };

  const handleApprovalChange = async (id: string, is_approved: boolean) => {
    try {
      await updateApproval.mutateAsync({ id, is_approved });
      toast.success(
        `Dealer ${is_approved ? "approved" : "disabled"} successfully`,
      );
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, "Failed to update dealer status."));
    }
  };

  const handleDelete = async (id: string) => {
    const confirmed = await confirm({
      title: "Delete Dealer?",
      description: "Are you sure you want to delete this dealer account? This action cannot be undone.",
      confirmText: "Delete Dealer",
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      await deleteDealer.mutateAsync(id);
      toast.success("Dealer deleted successfully");
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, "Failed to delete dealer."));
    }
  };

  const handleCreateDealer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDealerData.full_name.trim()) {
      toast.error("Full Name is required");
      return;
    }
    if (!newDealerData.phone.trim()) {
      toast.error("Phone Number is required");
      return;
    }
    if (newDealerData.phone.replace(/\D/g, "").length < 8) {
      toast.error("Please enter a valid phone number (at least 8 digits)");
      return;
    }
    if (!newDealerData.area.trim()) {
      toast.error("Area is required");
      return;
    }
    if (!newDealerData.sponsored_details.trim()) {
      toast.error("Dealer Address Details is required");
      return;
    }
    if (!newDealerData.password.trim() || newDealerData.password.length < 6) {
      toast.error("Password is required and must be at least 6 characters");
      return;
    }
    createDealerMutation.mutate(newDealerData);
  };

  const dealerStats = {
    total: users.length,
    approved: users.filter((u) => Boolean(u.is_approved)).length,
    pending: users.filter((u) => !u.is_approved).length,
    areas: new Set(users.map((u) => (u.area || "").trim().toLowerCase()).filter(Boolean)).size,
  };

  const togglePasswordReveal = (id: string) => {
    setRevealedPasswords((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const searchTerms = search
    .toLowerCase()
    .split(" ")
    .filter((term) => term.trim() !== "");

  const filtered = users.filter((u) => {
    if (approvalFilter === "approved" && !u.is_approved) return false;
    if (approvalFilter === "pending" && u.is_approved) return false;

    if (searchTerms.length === 0) return true;

    const searchableText = [
      u.full_name,
      u.email,
      u.area,
      u.phone,
      u.license_number,
      u.sponsored_details,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return searchTerms.every((term) => searchableText.includes(term));
  });

  return (
    <div className="space-y-5">
      {/* Shared Page Header & Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Staff &amp; Dealers Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage internal ERP access roles and wholesale B2B dealer accounts
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab("staff")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "staff"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>ERP Staff &amp; Roles</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("dealers")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "dealers"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Wholesale Dealers ({users.length})</span>
          </button>
        </div>
      </div>

      {activeTab === "staff" ? (
        <ErpStaffManager />
      ) : (
        <div className="space-y-4">
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200/80">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900 leading-tight">
                  Wholesale Dealers
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Manage wholesale dealer registrations, approvals, and territory details
                </p>
              </div>
            </div>

            <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="h-9 px-4 gap-1.5 text-xs font-semibold rounded-lg shrink-0">
                  <Plus className="w-4 h-4" />
                  Add Dealer
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-xl">
                <DialogHeader>
                  <DialogTitle className="text-lg font-semibold text-slate-900">
                    Create New Dealer
                  </DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreateDealer} className="space-y-4 mt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">
                        Full Name / Company <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        required
                        value={newDealerData.full_name}
                        onChange={(e) => setNewDealerData({ ...newDealerData, full_name: e.target.value })}
                        placeholder="e.g. Al Baraka Auto Parts"
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">
                        Password <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        required
                        minLength={6}
                        value={newDealerData.password}
                        onChange={(e) => setNewDealerData({ ...newDealerData, password: e.target.value })}
                        placeholder="Min 6 characters"
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">
                        Phone Number <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        type="tel"
                        required
                        value={newDealerData.phone}
                        onChange={(e) => setNewDealerData({ ...newDealerData, phone: e.target.value })}
                        placeholder="e.g. 96812345678"
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">
                        Email Address <span className="text-slate-400 font-normal">(Optional)</span>
                      </Label>
                      <Input
                        type="email"
                        value={newDealerData.email}
                        onChange={(e) => setNewDealerData({ ...newDealerData, email: e.target.value })}
                        placeholder="dealer@example.com"
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">
                        License Number <span className="text-slate-400 font-normal">(Optional)</span>
                      </Label>
                      <Input
                        value={newDealerData.license_number}
                        onChange={(e) => setNewDealerData({ ...newDealerData, license_number: e.target.value })}
                        placeholder="Commercial license #"
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">
                        Area <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        required
                        value={newDealerData.area}
                        onChange={(e) => setNewDealerData({ ...newDealerData, area: e.target.value })}
                        placeholder="e.g. Muscat"
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label className="text-xs font-medium text-slate-700">
                        Dealer Address Details <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        required
                        value={newDealerData.sponsored_details}
                        onChange={(e) => setNewDealerData({ ...newDealerData, sponsored_details: e.target.value })}
                        placeholder="Full shop & street address"
                        className="h-9 text-sm"
                      />
                    </div>
                  </div>
                  <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsCreateModalOpen(false)}
                      className="h-9 px-4 text-xs font-medium"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={createDealerMutation.isPending}
                      className="h-9 px-4 text-xs font-semibold"
                    >
                      {createDealerMutation.isPending && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                      Create Dealer
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200/80 p-4">
              <div className="text-xs font-medium text-slate-500">Total dealers</div>
              <div className="text-2xl font-semibold tabular-nums text-slate-900 mt-1">
                {dealerStats.total}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">Wholesale accounts</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-4">
              <div className="text-xs font-medium text-slate-500">Approved</div>
              <div className="text-2xl font-semibold tabular-nums text-emerald-700 mt-1">
                {dealerStats.approved}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">Active portal access</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-4">
              <div className="text-xs font-medium text-slate-500">Pending review</div>
              <div className="text-2xl font-semibold tabular-nums text-amber-700 mt-1">
                {dealerStats.pending}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">Awaiting approval</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-4">
              <div className="text-xs font-medium text-slate-500">Areas covered</div>
              <div className="text-2xl font-semibold tabular-nums text-slate-900 mt-1">
                {dealerStats.areas}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">Registered territories</div>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, phone, area, license"
                className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 transition-colors"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: "all", label: `All (${users.length})` },
                { id: "approved", label: `Approved (${dealerStats.approved})` },
                { id: "pending", label: `Pending (${dealerStats.pending})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setApprovalFilter(tab.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    approvalFilter === tab.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Dealers Table */}
          {isLoading ? (
            <div className="py-12 bg-white border border-slate-200/80 rounded-xl flex justify-center items-center">
              <Loader2 className="w-5 h-5 animate-spin text-slate-500 mr-2" />
              <span className="text-sm text-slate-500">Loading dealers...</span>
            </div>
          ) : error ? (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 p-6 rounded-xl text-center">
              <h3 className="font-semibold text-base mb-1">Failed to load dealers</h3>
              <p className="text-sm text-rose-700">
                {(error as Error).message || "An unexpected error occurred while communicating with Supabase."}
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 bg-white border border-slate-200/80 rounded-xl p-8">
              <UserIcon className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="font-semibold text-slate-900 text-base">No dealers found</h3>
              <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
                {search || approvalFilter !== "all"
                  ? "Try adjusting your search or approval filter."
                  : "Click Add Dealer to register a wholesale dealer account."}
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Dealer / Company</th>
                      <th className="py-3 px-4">Contact &amp; Login</th>
                      <th className="py-3 px-4">Location &amp; License</th>
                      <th className="py-3 px-4">Joined</th>
                      <th className="py-3 px-4">Approval</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((dealer) => {
                      const isRevealed = Boolean(revealedPasswords[dealer.id]);

                      return (
                        <tr key={dealer.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-semibold shrink-0">
                                {(dealer.full_name || "D").charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="font-medium text-slate-900">
                                  {dealer.full_name || "Unnamed Dealer"}
                                </div>
                                <Badge
                                  variant="outline"
                                  className={
                                    dealer.is_approved
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 font-medium text-[11px] mt-0.5"
                                      : "bg-amber-50 text-amber-700 border-amber-200 font-medium text-[11px] mt-0.5"
                                  }
                                >
                                  {dealer.is_approved ? "Approved" : "Pending"}
                                </Badge>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 space-y-1">
                            {dealer.phone && (
                              <div className="flex items-center gap-1.5 text-xs font-mono font-medium text-slate-700 tabular-nums">
                                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <a href={`tel:${dealer.phone}`} className="hover:text-blue-600">
                                  {dealer.phone}
                                </a>
                              </div>
                            )}
                            {dealer.email && (
                              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <a href={`mailto:${dealer.email}`} className="hover:text-blue-600 truncate max-w-[200px]">
                                  {dealer.email}
                                </a>
                              </div>
                            )}
                            {dealer.plain_password && (
                              <div className="flex items-center gap-1.5 text-xs text-slate-500 pt-0.5">
                                <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="font-mono text-slate-700">
                                  {isRevealed ? dealer.plain_password : "••••••••"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => togglePasswordReveal(dealer.id)}
                                  className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                                  title={isRevealed ? "Hide password" : "Show password"}
                                  aria-label={isRevealed ? "Hide password" : "Show password"}
                                >
                                  {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 space-y-1">
                            <div className="flex items-start gap-1.5 text-xs text-slate-700">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <div className="font-medium text-slate-800">
                                  {dealer.area || <span className="text-slate-400 italic font-normal">No area</span>}
                                </div>
                                {dealer.sponsored_details && (
                                  <div className="text-slate-500 truncate max-w-[220px]" title={dealer.sponsored_details}>
                                    {dealer.sponsored_details}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-slate-500">
                              <CreditCard className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>
                                {dealer.license_number || <span className="text-slate-400 italic">No license</span>}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              {new Date(dealer.created_at).toLocaleDateString("en-GB", {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                              })}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={Boolean(dealer.is_approved)}
                                disabled={updateApproval.isPending}
                                onCheckedChange={(checked) => handleApprovalChange(dealer.id, checked)}
                                aria-label={`Approve ${dealer.full_name || "dealer"}`}
                              />
                              <span className={`text-xs font-medium ${dealer.is_approved ? "text-emerald-700" : "text-slate-500"}`}>
                                {dealer.is_approved ? "Enabled" : "Disabled"}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDelete(dealer.id)}
                              disabled={deleteDealer.isPending}
                              className="h-8 w-8 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="Delete Dealer"
                              aria-label={`Delete ${dealer.full_name || "dealer"}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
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
      )}
    </div>
  );
};

export default UsersManager;
