import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  type ArchiveFilterTab,
  filterByArchiveStatus,
  ProductDeleteBlockedError,
  type ProductDependencyBreakdown,
} from "@/lib/product-filters";
import { buildProductGalleryList } from "@/lib/product-images";
import {
  AlertTriangle,
  Archive,
  Box,
  Edit,
  FileSpreadsheet,
  ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ProductTemplateWithDetails } from "../../domain/types";
import {
  buildProductStockMap,
  getDisplayStockForWarehouse,
  matchesStockFilter,
  type StockFilterMode,
} from "../../domain/stock-summary";
import { useWarehouses } from "@/modules/warehouse/presentation/hooks/useWarehouses";
import ProductImportModal from "../components/ProductImportModal";
import ProductStockCell from "../components/ProductStockCell";
import {
  useDeleteProductTemplate,
  useProductStockBalances,
  useProductTemplates,
  useSetProductActive,
} from "../hooks/useProducts";
import ProductFormModal from "./ProductFormModal";

interface ArchivePromptState {
  product: ProductTemplateWithDetails;
  breakdown: ProductDependencyBreakdown;
}

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: products, isLoading, isError, refetch } = useProductTemplates();
  const {
    data: stockBalances,
    isLoading: isLoadingStock,
    isError: isStockError,
    refetch: refetchStock,
  } = useProductStockBalances();
  const { warehouses = [] } = useWarehouses();
  const deleteProduct = useDeleteProductTemplate();
  const setProductActive = useSetProductActive();

  const [isOpen, setIsOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductTemplateWithDetails | null>(null);
  const [search, setSearch] = useState(() => searchParams.get("search") || "");
  const [archiveTab, setArchiveTab] = useState<ArchiveFilterTab>("active");
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>("all");
  const [stockFilter, setStockFilter] = useState<StockFilterMode>("all");
  const [deleteTarget, setDeleteTarget] = useState<ProductTemplateWithDetails | null>(null);
  const [archivePrompt, setArchivePrompt] = useState<ArchivePromptState | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    const q = searchParams.get("search");
    if (q !== null) {
      setSearch(q);
    }
  }, [searchParams]);

  const { activeCount, archivedCount, totalCount } = useMemo(() => {
    const list = products || [];
    const active = list.filter((p) => p.is_active !== false).length;
    const archived = list.length - active;
    return { activeCount: active, archivedCount: archived, totalCount: list.length };
  }, [products]);

  const matchesSearch = (p: ProductTemplateWithDetails, query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return Boolean(
      (p.name && p.name.toLowerCase().includes(q)) ||
        (p.item_code && p.item_code.toLowerCase().includes(q)) ||
        (p.brand?.name && p.brand.name.toLowerCase().includes(q)) ||
        (p.category?.name && p.category.name.toLowerCase().includes(q)) ||
        (p.variations &&
          p.variations.some((v: any) => v.sku && v.sku.toLowerCase().includes(q))),
    );
  };

  const productStockMap = useMemo(
    () => buildProductStockMap(products, stockBalances, warehouses),
    [products, stockBalances, warehouses],
  );

  const selectedWarehouseName = useMemo(() => {
    if (selectedWarehouseId === "all") return null;
    return (
      warehouses.find((w) => w.id === selectedWarehouseId)?.name || "Warehouse"
    );
  }, [warehouses, selectedWarehouseId]);

  const tabProducts = useMemo(
    () => filterByArchiveStatus(products, archiveTab),
    [products, archiveTab],
  );

  const filteredProducts = useMemo(
    () =>
      tabProducts.filter((p) => {
        if (!matchesSearch(p, search)) return false;
        if (stockFilter !== "all" && !(isLoadingStock && !stockBalances)) {
          const qty = getDisplayStockForWarehouse(
            productStockMap.get(p.id),
            selectedWarehouseId,
          );
          if (!matchesStockFilter(qty, stockFilter)) return false;
        }
        return true;
      }),
    [
      tabProducts,
      search,
      stockFilter,
      isLoadingStock,
      stockBalances,
      productStockMap,
      selectedWarehouseId,
    ],
  );

  const archivedSearchMatches = useMemo(() => {
    if (!search.trim() || archiveTab !== "active") return 0;
    return filterByArchiveStatus(products, "archived").filter((p) =>
      matchesSearch(p, search),
    ).length;
  }, [products, search, archiveTab]);

  const handleEdit = (product: ProductTemplateWithDetails) => {
    setEditingProduct(product);
    setIsOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    try {
      await deleteProduct.mutateAsync(target.id);
      toast.success(`"${target.name}" was deleted permanently.`);
      setDeleteTarget(null);
    } catch (error: any) {
      setDeleteTarget(null);
      if (error instanceof ProductDeleteBlockedError) {
        setArchivePrompt({
          product: target,
          breakdown: error.breakdown,
        });
        return;
      }
      toast.error(error?.message || "Failed to delete product.");
    }
  };

  const handleSetActiveStatus = async (
    product: ProductTemplateWithDetails,
    nextActive: boolean,
  ) => {
    try {
      setTogglingId(product.id);
      await setProductActive.mutateAsync({ id: product.id, isActive: nextActive });
      toast.success(
        nextActive
          ? `"${product.name}" restored to Active catalog.`
          : `"${product.name}" archived (hidden from POS, Sales & Storefront).`,
      );
      setArchivePrompt(null);
    } catch (error: any) {
      toast.error(error?.message || "Failed to update product status.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (!open) {
      setEditingProduct(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Products Management</h1>
          <p className="text-sm text-muted-foreground">Manage products and variations</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setIsImportOpen(true)}>
            <FileSpreadsheet className="w-4 h-4 mr-2 text-green-600" /> Import Excel / CSV
          </Button>
          <Button onClick={() => { setEditingProduct(null); setIsOpen(true); }}>
            <Plus className="w-4 h-4 mr-2" /> Add Product
          </Button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="inline-flex items-center rounded-lg border bg-muted/40 p-1 w-fit">
          {(
            [
              { id: "active", label: `Active (${activeCount})` },
              { id: "archived", label: `Archived (${archivedCount})` },
              { id: "all", label: `All (${totalCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setArchiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                archiveTab === tab.id
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={selectedWarehouseId}
            onValueChange={setSelectedWarehouseId}
          >
            <SelectTrigger className="w-44 h-9 text-xs">
              <SelectValue placeholder="All Warehouses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Warehouses</SelectItem>
              {warehouses.map((wh) => (
                <SelectItem key={wh.id} value={wh.id}>
                  {wh.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={stockFilter}
            onValueChange={(v) => setStockFilter(v as StockFilterMode)}
          >
            <SelectTrigger className="w-36 h-9 text-xs">
              <SelectValue placeholder="All Stock" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Stock</SelectItem>
              <SelectItem value="in_stock">In Stock (&gt; 0)</SelectItem>
              <SelectItem value="out_of_stock">Out of Stock (0)</SelectItem>
              <SelectItem value="negative">Negative (&lt; 0)</SelectItem>
            </SelectContent>
          </Select>

          <div className="relative w-full sm:w-72">
            <Input
              placeholder="Search by product name, code, brand..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSearchParams(e.target.value ? { search: e.target.value } : {});
              }}
              className="pr-8"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSearchParams({});
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {search && (
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              Found {filteredProducts.length} product{filteredProducts.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>
      </div>

      <div className="border rounded-md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-14">Image</TableHead>
              <TableHead>Item Code</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Brand</TableHead>
              <TableHead>Price (OMR)</TableHead>
              <TableHead>Variants</TableHead>
              <TableHead>
                {selectedWarehouseName
                  ? `Stock (${selectedWarehouseName})`
                  : "Stock Qty"}
              </TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <TableRow key={`skeleton-${i}`} className="animate-pulse">
                  <TableCell>
                    <div className="w-10 h-10 rounded-md bg-muted/70" />
                  </TableCell>
                  <TableCell><div className="h-4 w-20 bg-muted/60 rounded" /></TableCell>
                  <TableCell><div className="h-4 w-36 bg-muted/60 rounded" /></TableCell>
                  <TableCell><div className="h-4 w-24 bg-muted/50 rounded" /></TableCell>
                  <TableCell><div className="h-4 w-16 bg-muted/50 rounded" /></TableCell>
                  <TableCell><div className="h-4 w-14 bg-muted/60 rounded" /></TableCell>
                  <TableCell><div className="h-4 w-10 bg-muted/50 rounded" /></TableCell>
                  <TableCell><div className="h-5 w-14 bg-muted/60 rounded-full" /></TableCell>
                  <TableCell><div className="h-5 w-14 bg-muted/60 rounded-full" /></TableCell>
                  <TableCell className="text-right">
                    <div className="h-8 w-16 bg-muted/60 rounded ml-auto" />
                  </TableCell>
                </TableRow>
              ))
            ) : isError ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-8">
                  <p className="text-sm text-destructive font-medium mb-3">
                    Failed to load products. Please check your network.
                  </p>
                  <Button variant="outline" size="sm" onClick={() => refetch()}>
                    <RefreshCw className="w-3.5 h-3.5 mr-2" /> Try Again
                  </Button>
                </TableCell>
              </TableRow>
            ) : (
              filteredProducts.map((product) => {
                const productGallery = buildProductGalleryList(
                  product.image_url,
                  (product as any).images,
                );
                const thumbUrl = productGallery[0];
                const extraCount = productGallery.length - 1;
                return (
                <TableRow key={product.id}>
                  <TableCell>
                    <div className="relative w-10 h-10 rounded-md border bg-muted/30 flex items-center justify-center overflow-hidden shrink-0">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-muted-foreground/40" />
                      )}
                      {extraCount > 0 && (
                        <span
                          className="absolute bottom-0 right-0 bg-black/75 text-white text-[9px] font-bold px-1 rounded-tl leading-tight"
                          title={`${productGallery.length} images`}
                        >
                          +{extraCount}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-sm">{product.item_code}</TableCell>
                  <TableCell className="font-medium">{product.name}</TableCell>
                  <TableCell>{product.category?.name}</TableCell>
                  <TableCell>{product.brand?.name || "—"}</TableCell>
                  <TableCell className="font-semibold text-blue-600">
                    {(product as any).price != null ? Number((product as any).price).toFixed(3) : "0.000"}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1 text-sm">
                      <Box className="w-4 h-4 text-muted-foreground" />
                      {product.variations?.length || 0}
                    </div>
                  </TableCell>
                  <TableCell>
                    <ProductStockCell
                      productName={product.name}
                      summary={productStockMap.get(product.id)}
                      selectedWarehouseId={selectedWarehouseId}
                      isLoading={isLoadingStock}
                      isError={isStockError}
                    />
                  </TableCell>
                  <TableCell>
                    <span
                      className={`px-2 py-1 rounded-full text-xs ${product.is_active ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}
                    >
                      {product.is_active ? "Active" : "Inactive"}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Edit product"
                        onClick={() => handleEdit(product)}
                      >
                        <Edit className="w-4 h-4 text-blue-500" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={togglingId === product.id}
                        title={
                          product.is_active !== false
                            ? "Archive product (hide from POS, Sales & Storefront)"
                            : "Restore product to Active"
                        }
                        onClick={() =>
                          handleSetActiveStatus(product, product.is_active === false)
                        }
                      >
                        {togglingId === product.id ? (
                          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                        ) : product.is_active !== false ? (
                          <Archive className="w-4 h-4 text-amber-600" />
                        ) : (
                          <RotateCcw className="w-4 h-4 text-emerald-600" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Delete product"
                        disabled={
                          deleteProduct.isPending && deleteTarget?.id === product.id
                        }
                        onClick={() => setDeleteTarget(product)}
                      >
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
                );
              })
            )}
            {!isLoading && !isError && filteredProducts.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={10}
                  className="text-center py-8 text-muted-foreground"
                >
                  <div>
                    {archiveTab === "archived"
                      ? "No archived products found."
                      : "No products found."}
                  </div>
                  {archivedSearchMatches > 0 && (
                    <Button
                      variant="link"
                      size="sm"
                      className="mt-1 text-amber-600"
                      onClick={() => setArchiveTab("archived")}
                    >
                      Found {archivedSearchMatches} matching product(s) in Archived — View Archived
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Confirm Delete Dialog */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !deleteProduct.isPending) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Product Permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete{" "}
              <span className="font-semibold text-foreground">
                {deleteTarget?.name}
              </span>{" "}
              ({deleteTarget?.item_code})? If it has no order or stock ledger
              history, the product, its variations, and any price list entries
              will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteProduct.isPending}>
              Cancel
            </AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deleteProduct.isPending}
            >
              {deleteProduct.isPending && (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              )}
              Delete Permanently
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Auto-Prompt Archive Dialog when Product Has ERP History */}
      <AlertDialog
        open={!!archivePrompt}
        onOpenChange={(open) => {
          if (!open && !setProductActive.isPending) setArchivePrompt(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Cannot Delete — Product Has ERP History</span>
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm text-muted-foreground pt-1">
                <p>
                  <span className="font-semibold text-foreground">
                    {archivePrompt?.product.name}
                  </span>{" "}
                  ({archivePrompt?.product.item_code}) cannot be permanently
                  deleted because historical ERP records still reference it:
                </p>
                <ul className="list-disc pl-5 space-y-1 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 p-3 text-amber-900 dark:text-amber-200 text-xs font-medium">
                  {archivePrompt?.breakdown.blockingReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
                <p>
                  In Real ERP systems, products with transactions or stock balances
                  are{" "}
                  <strong className="text-foreground">
                    Archived (Set Inactive)
                  </strong>{" "}
                  instead of deleted. This hides it from your Storefront, POS,
                  Dealer Portal, and new orders while keeping past invoices and
                  reports intact.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={setProductActive.isPending}>
              {archivePrompt?.product.is_active === false ? "Close" : "Keep Active"}
            </AlertDialogCancel>
            {archivePrompt?.product.is_active !== false && (
              <Button
                className="bg-amber-600 hover:bg-amber-700 text-white"
                disabled={setProductActive.isPending}
                onClick={() =>
                  archivePrompt &&
                  handleSetActiveStatus(archivePrompt.product, false)
                }
              >
                {setProductActive.isPending ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Archive className="w-4 h-4 mr-2" />
                )}
                Archive Product (Set Inactive)
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ProductFormModal 
        isOpen={isOpen} 
        onOpenChange={handleOpenChange} 
        product={editingProduct} 
      />

      <ProductImportModal
        isOpen={isImportOpen}
        onOpenChange={setIsImportOpen}
        onImportSuccess={() => {
          refetch();
          refetchStock();
        }}
      />
    </div>
  );
}
