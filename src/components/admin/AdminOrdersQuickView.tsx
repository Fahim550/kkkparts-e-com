import { EditOrderDialog } from "@/components/admin/EditOrderDialog";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit,
  Eye,
  MoreVertical,
  Search,
  ShoppingCart,
  Store,
  TrendingUp,
  Truck,
  User,
  Users,
  UserCheck,
  XCircle
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

export interface OrderItem {
  productName: string;
  quantity: number;
  price: number;
  size?: string;
  color?: string;
}

export interface DashboardOrder {
  id: string;
  order_number: string;
  status: string;
  created_at: string;
  customer_name: string;
  customer_email?: string;
  customer_phone?: string;
  customer_group?: string;
  shipping_address?: string;
  total: number;
  type?: "sales_order" | "pos_receipt" | string;
  salesman_id?: string;
  salesman_name?: string;
  order_source?: string;
  items?: OrderItem[];
}

interface AdminOrdersQuickViewProps {
  orders: DashboardOrder[];
  isLoading?: boolean;
  portalType?: "admin" | "salesman";
}

const DEFAULT_PAGE_SIZE = 10;

export const AdminOrdersQuickView = ({
  orders = [],
  isLoading = false,
  portalType = "admin",
}: AdminOrdersQuickViewProps) => {
  // Session start time recorded when dashboard is opened
  const [sessionStartTime] = useState<Date>(() => {
    try {
      const stored = sessionStorage.getItem("admin_session_start_time");
      if (stored) return new Date(stored);
      const now = new Date();
      sessionStorage.setItem("admin_session_start_time", now.toISOString());
      return now;
    } catch {
      return new Date();
    }
  });

  const [activeTab, setActiveTab] = useState<
    "today" | "field" | "customer" | "dealer" | "session" | "delivered" | "all"
  >("today");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSalesman, setSelectedSalesman] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [editingOrder, setEditingOrder] = useState<DashboardOrder | null>(null);

  // Available unique salesmen in current orders list
  const availableSalesmen = useMemo(() => {
    const names = new Set<string>();
    orders.forEach((o) => {
      if (o.salesman_name) names.add(o.salesman_name);
    });
    return Array.from(names).sort();
  }, [orders]);

  // Helper date checkers
  const isToday = (dateStr?: string) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    const now = new Date();
    return (
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear()
    );
  };

  const isSession = (dateStr?: string) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return d.getTime() >= sessionStartTime.getTime() - 60000;
  };

  const isDelivered = (status?: string) => (status || "").toLowerCase() === "delivered";

  // Metrics for Today & Channels
  const todayMetrics = useMemo(() => {
    let count = 0;
    let customerCount = 0;
    let dealerCount = 0;
    let fieldCount = 0;
    let totalRevenue = 0;

    orders.forEach((o) => {
      const isField =
        o.order_source === "field_marketing" ||
        o.order_number?.startsWith("SO-FLD-") ||
        Boolean(o.salesman_name);
      if (isField) fieldCount++;

      if (isToday(o.created_at)) {
        count++;
        const amt = Number(o.total || 0);
        totalRevenue += amt;
        if (o.customer_group === "Dealer") {
          dealerCount++;
        } else {
          customerCount++;
        }
      }
    });

    return {
      count,
      customerCount,
      dealerCount,
      fieldCount,
      totalRevenue,
    };
  }, [orders]);

  // Tab metrics: Active vs Delivered counts
  const tabCounts = useMemo(() => {
    let todayActive = 0;
    let fieldActive = 0;
    let customerActive = 0;
    let dealerActive = 0;
    let sessionActive = 0;
    let allActive = 0;
    let deliveredCount = 0;

    orders.forEach((o) => {
      const deliv = isDelivered(o.status);
      if (deliv) {
        deliveredCount++;
      } else {
        allActive++;
        const isField =
          o.order_source === "field_marketing" ||
          o.order_number?.startsWith("SO-FLD-") ||
          Boolean(o.salesman_name);
        if (isField) fieldActive++;

        if (isToday(o.created_at)) {
          todayActive++;
          if (o.customer_group === "Dealer") {
            dealerActive++;
          } else {
            customerActive++;
          }
        }

        if (isSession(o.created_at)) {
          sessionActive++;
        }
      }
    });

    return {
      todayActive,
      fieldActive,
      customerActive,
      dealerActive,
      sessionActive,
      allActive,
      deliveredCount,
    };
  }, [orders, sessionStartTime]);

  // Session count
  const sessionOrdersCount = useMemo(() => {
    return orders.filter((o) => isSession(o.created_at)).length;
  }, [orders, sessionStartTime]);

  // Filtered orders list based on active tab and search
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const isDeliv = isDelivered(o.status);

      // 1. Tab filter
      if (activeTab === "delivered") {
        if (!isDeliv) return false;
      } else {
        // Exclude delivered orders from all regular / active tabs to simplify the table
        if (isDeliv) return false;

        if (activeTab === "today") {
          if (!isToday(o.created_at)) return false;
        } else if (activeTab === "field") {
          const isField =
            o.order_source === "field_marketing" ||
            o.order_number?.startsWith("SO-FLD-") ||
            Boolean(o.salesman_name);
          if (!isField) return false;
        } else if (activeTab === "customer") {
          if (!isToday(o.created_at) || o.customer_group === "Dealer") return false;
        } else if (activeTab === "dealer") {
          if (!isToday(o.created_at) || o.customer_group !== "Dealer") return false;
        } else if (activeTab === "session") {
          if (!isSession(o.created_at)) return false;
        }
        // "all" shows all non-delivered orders
      }

      // 2. Salesman filter
      if (selectedSalesman !== "all") {
        if (o.salesman_name !== selectedSalesman) return false;
      }

      // 3. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesNumber = o.order_number?.toLowerCase().includes(q);
        const matchesName = o.customer_name?.toLowerCase().includes(q);
        const matchesPhone = o.customer_phone?.toLowerCase().includes(q);
        const matchesEmail = o.customer_email?.toLowerCase().includes(q);
        const matchesSalesman = o.salesman_name?.toLowerCase().includes(q);
        if (!matchesNumber && !matchesName && !matchesPhone && !matchesEmail && !matchesSalesman) {
          return false;
        }
      }

      return true;
    });
  }, [orders, activeTab, searchQuery, selectedSalesman, sessionStartTime]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const validCurrentPage = Math.min(currentPage, totalPages);

  const paginatedOrders = useMemo(() => {
    const start = (validCurrentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, validCurrentPage, pageSize]);

  // When tab or search changes, reset page to 1
  const handleTabChange = (
    tab: "today" | "field" | "customer" | "dealer" | "session" | "delivered" | "all"
  ) => {
    setActiveTab(tab);
    setCurrentPage(1);
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setCurrentPage(1);
  };

  const isSalesmanPortal = portalType === "salesman";

  const getOrderLink = (order: DashboardOrder) => {
    if (isSalesmanPortal) {
      return `/salesman/orders`;
    }
    if (order.type === "pos_receipt") {
      return `/admin/pos/receipt/${order.id}`;
    }
    if (order.customer_group === "Dealer") {
      return `/admin/dealer-orders/${order.id}`;
    }
    return `/admin/orders/${order.id}`;
  };

  const getStatusBadge = (status?: string) => {
    const s = (status || "pending").toLowerCase();
    switch (s) {
      case "confirmed":
        return {
          label: "Confirmed",
          cls: "bg-blue-50 text-blue-700 border-blue-200",
          icon: CheckCircle2,
        };
      case "shipped":
        return {
          label: "Shipped",
          cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
          icon: Truck,
        };
      case "delivered":
      case "paid":
        return {
          label: s === "paid" ? "Paid" : "Delivered",
          cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
          icon: CheckCircle2,
        };
      case "partial":
        return {
          label: "Partial",
          cls: "bg-amber-50 text-amber-700 border-amber-200",
          icon: Clock,
        };
      case "cancelled":
      case "unpaid":
        return {
          label: s === "unpaid" ? "Unpaid" : "Cancelled",
          cls: "bg-rose-50 text-rose-700 border-rose-200",
          icon: XCircle,
        };
      case "pending":
      default:
        return {
          label: "Pending",
          cls: "bg-amber-50 text-amber-800 border-amber-200",
          icon: Clock,
        };
    }
  };

  const formatTime = (dateStr?: string) => {
    if (!dateStr) return "";
    try {
      const d = new Date(dateStr);
      return d.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "";
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="w-full max-w-full min-w-0 bg-white border-b border-gray-200 overflow-hidden">
      {/* Top Header & Metrics Section */}
      <div className="p-4 sm:p-5 border-b border-gray-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          {/* Title & Live Status */}
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
                <ShoppingCart className="w-4 h-4 text-blue-600" />
              </div>
              <h3 className="text-gray-900 text-lg font-bold">
                Today&apos;s Orders Quick View
              </h3>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Session Active
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Live activity of retail customer &amp; wholesale dealer orders
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/admin/field-marketers"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-all shadow-xs"
              title="View Field Marketer Orders & Performance"
            >
              <Store className="w-3.5 h-3.5 text-emerald-600" />
              <span>Field Marketers</span>
              <ChevronRight className="w-3.5 h-3.5 text-emerald-500" />
            </Link>
          </div>
        </div>

        {/* High-Visibility KPI Cards Grid (Analytics & Reports Card UI Style) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
          <Link
            to={isSalesmanPortal ? "/salesman/orders" : "/admin/orders"}
            className="block group"
          >
            <Card className="hover:border-blue-400 transition-all shadow-xs hover:shadow-md bg-white h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-gray-600 group-hover:text-blue-600 transition-colors">
                  Today&apos;s Orders
                </CardTitle>
                <div className="p-1.5 rounded-md bg-slate-50 group-hover:bg-blue-50 text-slate-500 group-hover:text-blue-600 transition-colors">
                  <ShoppingCart className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl sm:text-3xl font-bold text-gray-900 group-hover:text-blue-600 transition-colors">
                  {todayMetrics.count}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Active orders placed today
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link
            to={isSalesmanPortal ? "/salesman/orders" : "/admin/field-marketers"}
            className="block group"
          >
            <Card className="hover:border-emerald-400 transition-all shadow-xs hover:shadow-md bg-white h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-emerald-700 group-hover:text-emerald-800 transition-colors">
                  Field Orders
                </CardTitle>
                <div className="p-1.5 rounded-md bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100 transition-colors">
                  <Store className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl sm:text-3xl font-bold text-emerald-700">
                  {todayMetrics.fieldCount}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Booked by field sales reps
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link
            to={isSalesmanPortal ? "/salesman/shops" : "/admin/orders"}
            className="block group"
          >
            <Card className="hover:border-blue-400 transition-all shadow-xs hover:shadow-md bg-white h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-blue-700 group-hover:text-blue-800 transition-colors">
                  Customers
                </CardTitle>
                <div className="p-1.5 rounded-md bg-blue-50 text-blue-600 group-hover:bg-blue-100 transition-colors">
                  <Users className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl sm:text-3xl font-bold text-blue-700">
                  {todayMetrics.customerCount}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Retail customer bookings
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link
            to={isSalesmanPortal ? "/salesman/shops" : "/admin/dealer-orders"}
            className="block group"
          >
            <Card className="hover:border-purple-400 transition-all shadow-xs hover:shadow-md bg-white h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-purple-700 group-hover:text-purple-800 transition-colors">
                  Dealers
                </CardTitle>
                <div className="p-1.5 rounded-md bg-purple-50 text-purple-600 group-hover:bg-purple-100 transition-colors">
                  <UserCheck className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl sm:text-3xl font-bold text-purple-700">
                  {todayMetrics.dealerCount}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  B2B garage &amp; wholesale orders
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link
            to={isSalesmanPortal ? "/salesman/dashboard" : "/admin/reports/sales"}
            className="block group"
          >
            <Card className="hover:border-emerald-400 transition-all shadow-xs hover:shadow-md bg-white h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-emerald-700 group-hover:text-emerald-800 transition-colors">
                  Today&apos;s Value
                </CardTitle>
                <div className="p-1.5 rounded-md bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100 transition-colors">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl sm:text-3xl font-bold text-emerald-700 truncate">
                  OMR {todayMetrics.totalRevenue.toFixed(3)}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Total revenue booked today
                </p>
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* Filter Section: 2 Full-Width Tabs Rows + Dedicated Search Row */}
        <div className="mt-3.5 pt-3 border-t border-gray-100 space-y-2">
          {/* Unified Filter Tabs Card (2 Full-Width Rows) */}
          <div className="w-full p-1.5 bg-slate-100/80 rounded-xl border border-slate-200/70 space-y-1.5 shadow-2xs">
            {/* Row 1: Daily & Channel Tabs (4 columns taking 100% full width) */}
            <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <button
                onClick={() => handleTabChange("today")}
                title="Today's Orders"
                className={`w-full flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-2 text-xs rounded-lg transition-all ${
                  activeTab === "today"
                    ? "bg-blue-600 text-white shadow-xs font-semibold ring-2 ring-blue-600/20"
                    : "bg-white text-gray-700 hover:text-gray-900 hover:bg-slate-50 border border-gray-200/70 font-medium shadow-2xs"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Clock className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="font-semibold whitespace-nowrap">Today&apos;s Orders</span>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 min-w-[20px] text-center ${
                    activeTab === "today"
                      ? "bg-white/20 text-white"
                      : "bg-blue-100 text-blue-800"
                  }`}
                >
                  {tabCounts.todayActive}
                </span>
              </button>

              <button
                onClick={() => handleTabChange("field")}
                title="Field Salesman Orders"
                className={`w-full flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-2 text-xs rounded-lg transition-all ${
                  activeTab === "field"
                    ? "bg-emerald-600 text-white shadow-xs font-semibold ring-2 ring-emerald-600/20"
                    : "bg-white text-gray-700 hover:text-emerald-800 hover:bg-slate-50 border border-gray-200/70 font-medium shadow-2xs"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Store className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="font-semibold whitespace-nowrap">Field Salesman</span>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 min-w-[20px] text-center ${
                    activeTab === "field"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {tabCounts.fieldActive}
                </span>
              </button>

              <button
                onClick={() => handleTabChange("customer")}
                title="Customers Today"
                className={`w-full flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-2 text-xs rounded-lg transition-all ${
                  activeTab === "customer"
                    ? "bg-blue-600 text-white shadow-xs font-semibold ring-2 ring-blue-600/20"
                    : "bg-white text-gray-700 hover:text-blue-700 hover:bg-slate-50 border border-gray-200/70 font-medium shadow-2xs"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <User className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="font-semibold whitespace-nowrap">Customers Today</span>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 min-w-[20px] text-center ${
                    activeTab === "customer"
                      ? "bg-white/20 text-white"
                      : "bg-blue-100 text-blue-800"
                  }`}
                >
                  {tabCounts.customerActive}
                </span>
              </button>

              <button
                onClick={() => handleTabChange("dealer")}
                title="Dealers Today"
                className={`w-full flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-2 text-xs rounded-lg transition-all ${
                  activeTab === "dealer"
                    ? "bg-purple-600 text-white shadow-xs font-semibold ring-2 ring-purple-600/20"
                    : "bg-white text-gray-700 hover:text-purple-700 hover:bg-slate-50 border border-gray-200/70 font-medium shadow-2xs"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Store className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="font-semibold whitespace-nowrap">Dealers Today</span>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 min-w-[20px] text-center ${
                    activeTab === "dealer"
                      ? "bg-white/20 text-white"
                      : "bg-purple-100 text-purple-800"
                  }`}
                >
                  {tabCounts.dealerActive}
                </span>
              </button>
            </div>

            {/* Row 2: Status & Session Tabs (3 columns taking 100% full width) */}
            <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              <button
                onClick={() => handleTabChange("session")}
                title="This Session"
                className={`w-full flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-2 text-xs rounded-lg transition-all ${
                  activeTab === "session"
                    ? "bg-teal-600 text-white shadow-xs font-semibold ring-2 ring-teal-600/20"
                    : "bg-white text-gray-700 hover:text-teal-700 hover:bg-slate-50 border border-gray-200/70 font-medium shadow-2xs"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Activity className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="font-semibold whitespace-nowrap">This Session</span>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 min-w-[20px] text-center ${
                    activeTab === "session"
                      ? "bg-white/20 text-white"
                      : "bg-teal-100 text-teal-800"
                  }`}
                >
                  {tabCounts.sessionActive}
                </span>
              </button>

              <button
                onClick={() => handleTabChange("delivered")}
                title="Delivered Orders"
                className={`w-full flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-2 text-xs rounded-lg transition-all ${
                  activeTab === "delivered"
                    ? "bg-emerald-600 text-white shadow-xs font-semibold ring-2 ring-emerald-600/20"
                    : "bg-white text-emerald-800 hover:bg-emerald-50 border border-emerald-200/80 font-medium shadow-2xs"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      activeTab === "delivered" ? "text-white" : "text-emerald-600"
                    }`}
                  />
                  <span className="font-semibold whitespace-nowrap">Delivered Orders</span>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 min-w-[20px] text-center ${
                    activeTab === "delivered"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-100 text-emerald-800 font-bold"
                  }`}
                >
                  {tabCounts.deliveredCount}
                </span>
              </button>

              <button
                onClick={() => handleTabChange("all")}
                title="All Orders"
                className={`w-full flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-2 text-xs rounded-lg transition-all ${
                  activeTab === "all"
                    ? "bg-slate-900 text-white shadow-xs font-semibold ring-2 ring-slate-900/20"
                    : "bg-white text-gray-700 hover:text-gray-900 hover:bg-slate-50 border border-gray-200/70 font-medium shadow-2xs"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <ShoppingCart className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="font-semibold whitespace-nowrap">All Orders</span>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 min-w-[20px] text-center ${
                    activeTab === "all"
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-700 border border-slate-200"
                  }`}
                >
                  {tabCounts.allActive}
                </span>
              </button>
            </div>
          </div>

          {/* Row 2: Search Bar & Sales Rep in a dedicated full row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <div className="flex items-center gap-2 flex-1 max-w-2xl">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Search orders by number, customer, phone, email, salesman..."
                  className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-gray-200 rounded-lg text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition font-medium"
                />
                {searchQuery && (
                  <button
                    onClick={() => handleSearchChange("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs w-4 h-4 flex items-center justify-center rounded-full hover:bg-gray-200"
                    title="Clear search"
                  >
                    ×
                  </button>
                )}
              </div>

              {availableSalesmen.length > 0 && !isSalesmanPortal && (
                <div className="relative sm:w-44 shrink-0">
                  <SearchableSelect
                    options={[
                      { value: "all", label: "All Sales Reps" },
                      ...availableSalesmen.map((name) => ({
                        value: name,
                        label: name,
                      })),
                    ]}
                    value={selectedSalesman}
                    onValueChange={(val) => {
                      setSelectedSalesman(val);
                      setCurrentPage(1);
                    }}
                    placeholder="All Sales Reps"
                    searchPlaceholder="Search sales rep..."
                    className="h-9 text-xs bg-slate-50 border-gray-200 rounded-lg font-medium"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto text-xs text-gray-500">
              <span className="font-medium">
                Showing <strong className="text-gray-900 font-bold">{filteredOrders.length}</strong> orders
              </span>
              {(searchQuery || selectedSalesman !== "all") && (
                <button
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedSalesman("all");
                    setCurrentPage(1);
                  }}
                  className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-2 py-1 rounded transition border border-rose-200/60"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Orders Table Container (Guaranteed constrained - never overflows parent) */}
      <div className="w-full max-w-full min-w-0 overflow-x-auto">
        <table className="w-full min-w-[620px] text-left border-collapse table-fixed">
          <thead>
            <tr className="bg-slate-50/80 border-b border-gray-200/80 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              <th className="py-2.5 px-4 w-[110px]">Time</th>
              <th className="py-2.5 px-3 w-[150px]">Order #</th>
              <th className="py-2.5 px-3 w-[180px]">Customer / Dealer</th>
              <th className="py-2.5 px-3 w-[90px]">Type</th>
              <th className="py-2.5 px-3 w-[80px]">Items</th>
              <th className="py-2.5 px-3 w-[120px] text-right">Total</th>
              <th className="py-2.5 px-3 w-[100px] text-center">Status</th>
              <th className="py-2.5 px-3 w-[60px] text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-xs">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i} className="animate-pulse">
                  <td className="py-3 px-4"><div className="h-4 bg-gray-200 rounded w-16" /></td>
                  <td className="py-3 px-3"><div className="h-4 bg-gray-200 rounded w-24" /></td>
                  <td className="py-3 px-3"><div className="h-4 bg-gray-200 rounded w-28" /></td>
                  <td className="py-3 px-3"><div className="h-5 bg-gray-200 rounded-full w-14" /></td>
                  <td className="py-3 px-3"><div className="h-4 bg-gray-200 rounded w-12" /></td>
                  <td className="py-3 px-3 text-right"><div className="h-4 bg-gray-200 rounded w-16 ml-auto" /></td>
                  <td className="py-3 px-3"><div className="h-5 bg-gray-200 rounded-full w-16 mx-auto" /></td>
                  <td className="py-3 px-3 text-center"><div className="h-6 w-6 bg-gray-200 rounded-md mx-auto" /></td>
                </tr>
              ))
            ) : paginatedOrders.length > 0 ? (
              paginatedOrders.map((order) => {
                const isDealer = order.customer_group === "Dealer";
                const isPos = order.type === "pos_receipt";
                const statusMeta = getStatusBadge(order.status);
                const itemsCount = (order.items || []).reduce(
                  (sum, item) => sum + Number(item.quantity || 1),
                  0
                );
                const orderLink = getOrderLink(order);

                return (
                  <tr
                    key={order.id}
                    className="hover:bg-slate-50/70 transition-colors group"
                  >
                    {/* Time / Date */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-gray-900 leading-tight">
                        {formatTime(order.created_at) || "Today"}
                      </div>
                      <span className="text-[10px] text-gray-400">
                        {formatDate(order.created_at)}
                      </span>
                    </td>

                    {/* Order # */}
                    <td className="py-3 px-3 truncate">
                      <div className="flex items-center gap-1.5 truncate">
                        <Link
                          to={orderLink}
                          className="font-bold text-gray-900 group-hover:text-blue-600 transition hover:underline truncate"
                          title={order.order_number || order.id}
                        >
                          {order.order_number || order.id.slice(0, 8)}
                        </Link>
                        {isPos && (
                          <span
                            title="Point of Sale Receipt"
                            className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-semibold bg-gray-100 text-gray-600 border border-gray-200 shrink-0"
                          >
                            POS
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Customer / Dealer */}
                    <td className="py-3 px-3 truncate">
                      <div className="font-semibold text-gray-800 truncate" title={order.customer_name}>
                        {order.customer_name || "Walk-in Customer"}
                      </div>
                      <div className="text-[10px] text-gray-400 truncate">
                        {order.customer_phone || order.customer_email || "No contact"}
                      </div>
                      {(order.salesman_name || order.order_source === "field_marketing" || order.order_number?.startsWith("SO-FLD-")) && (
                        <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                          <span
                            title="Field Marketing / Sales Rep Order"
                            className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                          >
                            <Store className="w-2.5 h-2.5 text-emerald-600" />
                            <span>Field Marketing</span>
                          </span>
                          {order.salesman_name && (
                            <span
                              title="Sales Rep"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200"
                            >
                              <UserCheck className="w-2.5 h-2.5 text-amber-600" />
                              <span className="truncate max-w-[100px]">{order.salesman_name}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Type Badge */}
                    <td className="py-3 px-3 whitespace-nowrap">
                      {(order.order_source === "field_marketing" ||
                        order.order_number?.startsWith("SO-FLD-") ||
                        Boolean(order.salesman_name)) ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <Store className="w-2.5 h-2.5 text-emerald-600" />
                          Field
                        </span>
                      ) : isDealer ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                          <Store className="w-2.5 h-2.5 text-purple-600" />
                          Dealer
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          <User className="w-2.5 h-2.5 text-blue-600" />
                          Customer
                        </span>
                      )}
                    </td>

                    {/* Items */}
                    <td className="py-3 px-3">
                      <div className="font-medium text-gray-700 whitespace-nowrap">
                        {itemsCount} item{itemsCount !== 1 ? "s" : ""}
                      </div>
                      {(order.items || []).length > 0 && (
                        <div
                          className="text-[10px] text-gray-400 truncate max-w-[140px]"
                          title={(order.items || []).map((i) => `${i.quantity}x ${i.productName}`).join(", ")}
                        >
                          {order.items![0].productName}
                          {(order.items || []).length > 1 ? ` +${order.items!.length - 1}` : ""}
                        </div>
                      )}
                    </td>

                    {/* Total Amount */}
                    <td className="py-3 px-3 text-right font-bold text-gray-900 whitespace-nowrap">
                      OMR {Number(order.total || 0).toFixed(3)}
                    </td>

                    {/* Status */}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusMeta.cls}`}
                      >
                        {statusMeta.label}
                      </span>
                    </td>

                    {/* Actions: 3-dot dropdown menu */}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition inline-flex items-center justify-center cursor-pointer"
                            title="Order actions"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-36 bg-white shadow-md border border-gray-200 rounded-lg p-1 z-50">
                          <DropdownMenuItem asChild>
                            <Link
                              to={orderLink}
                              className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-slate-100 rounded cursor-pointer w-full"
                            >
                              <Eye className="w-3.5 h-3.5 text-blue-600" />
                              <span>View Order</span>
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setEditingOrder(order)}
                            className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-slate-100 rounded cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5 text-slate-600" />
                            <span>Edit Order</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={8} className="py-8 text-center">
                  <div className="flex flex-col items-center justify-center text-gray-400 max-w-sm mx-auto">
                    <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2 border border-emerald-100">
                      <Activity className="w-5 h-5 animate-pulse" />
                    </div>
                    <p className="text-xs font-bold text-gray-800">
                      {activeTab === "today"
                        ? "No active orders received today yet"
                        : activeTab === "session"
                        ? "No active orders received in this session yet"
                        : activeTab === "delivered"
                        ? "No delivered orders found"
                        : "No matching orders found"}
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5 mb-3 leading-relaxed">
                      {activeTab === "today"
                        ? "Incoming open orders placed today will appear here in real-time."
                        : activeTab === "delivered"
                        ? "Orders marked as delivered will appear here."
                        : "Try selecting a different filter tab or checking order history."}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleTabChange("all")}
                        className="text-xs font-semibold px-3 py-1.5 rounded-md bg-gray-100 text-gray-700 hover:bg-gray-200 transition"
                      >
                        Browse All History
                      </button>
                      <Link
                        to="/admin/sales/new"
                        className="text-xs font-semibold px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-700 transition"
                      >
                        + Create Sale
                      </Link>
                    </div>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Bar: Pagination + Manager Links */}
      <div className="p-3 px-4 sm:px-5 bg-slate-50/60 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs">
        {/* Count & Pagination Controls */}
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-gray-500">
            Showing{" "}
            <span className="font-semibold text-gray-800">
              {filteredOrders.length > 0 ? (validCurrentPage - 1) * pageSize + 1 : 0}
              -
              {Math.min(validCurrentPage * pageSize, filteredOrders.length)}
            </span>{" "}
            of{" "}
            <span className="font-semibold text-gray-800">
              {filteredOrders.length}
            </span>{" "}
            orders
          </span>

          {/* Page size dropdown */}
          <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
            <span>Show:</span>
            <div className="w-16">
              <SearchableSelect
                options={[
                  { value: "10", label: "10" },
                  { value: "20", label: "20" },
                  { value: "50", label: "50" },
                ]}
                value={String(pageSize)}
                onValueChange={(val) => {
                  setPageSize(Number(val));
                  setCurrentPage(1);
                }}
                searchPlaceholder="Size..."
                className="h-7 px-2 text-xs text-gray-700 font-medium"
                contentClassName="min-w-[100px]"
              />
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={validCurrentPage === 1}
                className="p-1 rounded border border-gray-200 bg-white text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50"
                title="Previous page"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-medium text-gray-600 px-1">
                {validCurrentPage} / {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={validCurrentPage === totalPages}
                className="p-1 rounded border border-gray-200 bg-white text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50"
                title="Next page"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Direct Links to Full Managers */}
        {isSalesmanPortal ? (
          <div className="flex items-center gap-3">
            <Link
              to="/salesman/orders"
              className="text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 hover:underline"
            >
              Field Orders Log <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Link
              to="/admin/orders"
              className="text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 hover:underline"
            >
              Customer Orders <ArrowRight className="w-3 h-3" />
            </Link>
            <span className="text-gray-300">|</span>
            <Link
              to="/admin/dealer-orders"
              className="text-purple-600 hover:text-purple-800 font-semibold flex items-center gap-1 hover:underline"
            >
              Dealer Orders <ArrowRight className="w-3 h-3" />
            </Link>
            <span className="text-gray-300">|</span>
            <Link
              to="/admin/field-marketers"
              className="text-emerald-700 hover:text-emerald-900 font-semibold flex items-center gap-1 hover:underline"
              title="View Field Marketer Orders & Performance"
            >
              <Store className="w-3 h-3 text-emerald-600" />
              Field Marketer Orders <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        )}
      </div>

      {/* Controlled Edit Order Modal for 3-dot action */}
      {editingOrder && (
        <EditOrderDialog
          order={editingOrder}
          open={!!editingOrder}
          onOpenChange={(isOpen) => {
            if (!isOpen) setEditingOrder(null);
          }}
        />
      )}
    </div>
  );
};
