import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { uploadProductImage } from "@/lib/image-upload";
import { buildProductGalleryList } from "@/lib/product-images";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImageIcon, Loader2, Package, Plus, Star, Trash2, Upload, X } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { ProductSchema } from "../../domain/schemas";
import { ProductTemplateWithDetails } from "../../domain/types";
import { useCreateBrand, useBrands } from "../hooks/useBrands";
import { useCreateCategory, useCategories } from "../hooks/useCategories";
import {
  useCreateProductTemplate,
  useCreateProductVariation,
  useDeleteProductVariation,
  useUpdateProductTemplate,
} from "../hooks/useProducts";
import { useCreateUOM, useUOMs } from "../hooks/useUOMs";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LocationCombobox } from "@/components/LocationCombobox";
import { SupplierCombobox } from "@/components/SupplierCombobox";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useSuppliers } from "@/modules/supplier/presentation/hooks/useSuppliers";
import { resolveDefaultWarehouse } from "@/modules/warehouse/domain/default-warehouse";
import {
  buildWarehouseLocationOptions,
  findBinIdForLocationValue,
} from "@/modules/warehouse/domain/location-options";
import { WarehouseRepository } from "@/modules/warehouse/infrastructure/repositories/warehouse.repository";
import { useWarehouseLocations } from "@/modules/warehouse/presentation/hooks/useWarehouseLocations";
import { InventoryEngine } from "@/modules/inventory/application/services/inventory.engine";
import { PurchaseOrderService } from "@/modules/purchase/application/services/purchase-order.service";
import { PurchaseInvoiceService } from "@/modules/purchase/application/services/invoice.service";
import { AccountingEngine } from "@/modules/accounting/application/services/accounting.engine";
import { supabase } from "@/integrations/supabase/client";

type ProductFormData = z.infer<typeof ProductSchema>;

interface ProductFormModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  product: ProductTemplateWithDetails | null;
  onSuccess?: (product: any, variation?: any) => void;
  quickSaleMode?: boolean;
  warehouseId?: string;
}

// ── Reusable Quick-Create Popover ────────────────────────────────────────────
interface QuickCreatePopoverProps {
  label: string;
  fields: { name: string; placeholder: string; required?: boolean }[];
  isLoading: boolean;
  onSave: (values: Record<string, string>) => Promise<void>;
}

function QuickCreatePopover({ label, fields, isLoading, onSave }: QuickCreatePopoverProps) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});

  const isValid = fields
    .filter((f) => f.required !== false)
    .every((f) => (values[f.name] || "").trim() !== "");

  const handleSave = async () => {
    if (!isValid) return;
    await onSave(values);
    setValues({});
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0"
          title={`Quick create ${label}`}
        >
          <Plus className="w-4 h-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-4 space-y-3" align="start" side="bottom">
        <p className="text-sm font-semibold">Quick Create {label}</p>
        {fields.map((field) => (
          <div key={field.name} className="space-y-1">
            <Label className="text-xs">
              {field.name.charAt(0).toUpperCase() + field.name.slice(1).replace(/_/g, " ")}
              {field.required !== false && <span className="text-red-500 ml-0.5">*</span>}
            </Label>
            <Input
              placeholder={field.placeholder}
              value={values[field.name] || ""}
              onChange={(e) => setValues((v) => ({ ...v, [field.name]: e.target.value }))}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleSave(); } }}
              className="h-8 text-sm"
            />
          </div>
        ))}
        <div className="flex gap-2 pt-1">
          <Button
            type="button"
            size="sm"
            className="flex-1 h-8"
            onClick={handleSave}
            disabled={isLoading || !isValid}
          >
            {isLoading && <Loader2 className="w-3 h-3 mr-1.5 animate-spin" />}
            Create
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8"
            onClick={() => { setValues({}); setOpen(false); }}
          >
            Cancel
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function ProductFormModal({
  isOpen,
  onOpenChange,
  product,
  onSuccess,
  quickSaleMode = false,
  warehouseId,
}: ProductFormModalProps) {
  const queryClient = useQueryClient();
  const { data: brands } = useBrands();
  const { data: categories } = useCategories();
  const { data: uoms } = useUOMs();
  const { suppliers } = useSuppliers();

  const { data: warehouses } = useQuery({
    queryKey: ["warehouses"],
    queryFn: () => WarehouseRepository.getAll(),
    enabled: isOpen,
  });

  const resolvedDefaultWarehouseId = useMemo(
    () => warehouseId || resolveDefaultWarehouse(warehouses)?.id || "",
    [warehouseId, warehouses],
  );

  const { zones, createZone } = useWarehouseLocations(resolvedDefaultWarehouseId);
  const locationOptions = useMemo(
    () => buildWarehouseLocationOptions(zones),
    [zones],
  );

  const [showOpeningStock, setShowOpeningStock] = useState<boolean>(false);
  const [supplierId, setSupplierId] = useState<string>("");
  const [openingQty, setOpeningQty] = useState<number>(0);
  const [unitCost, setUnitCost] = useState<number>(0);
  const [targetWarehouseId, setTargetWarehouseId] = useState<string>(warehouseId || "");
  const [paymentType, setPaymentType] = useState<"Cash" | "Credit">("Cash");
  const [amountPaid, setAmountPaid] = useState<number>(0);

  const createProduct = useCreateProductTemplate();
  const updateProduct = useUpdateProductTemplate();
  
  const createVariation = useCreateProductVariation();
  const deleteVariation = useDeleteProductVariation();

  const createCategory = useCreateCategory();
  const createBrand = useCreateBrand();
  const createUOM = useCreateUOM();

  const [isUploading, setIsUploading] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ProductFormData>({
    resolver: zodResolver(ProductSchema),
    defaultValues: { is_active: true, has_variants: false, is_new: true, images: [] },
  });

  const galleryImages = watch("images") || [];
  const watchedOriginalPrice = watch("original_price");
  const watchedLocation = watch("location") || "";

  useEffect(() => {
    if (warehouseId) {
      setTargetWarehouseId(warehouseId);
    }
  }, [warehouseId]);

  useEffect(() => {
    const defaultWh = resolveDefaultWarehouse(warehouses);
    if (!targetWarehouseId && (warehouseId || defaultWh)) {
      setTargetWarehouseId(warehouseId || defaultWh?.id || "");
    }
  }, [warehouses, targetWarehouseId, warehouseId]);

  // Sync original_price to unitCost if unitCost hasn't been set or matches previous original_price
  useEffect(() => {
    if (watchedOriginalPrice !== undefined && !product && (unitCost === 0 || unitCost === watchedOriginalPrice)) {
      setUnitCost(Number(watchedOriginalPrice) || 0);
    }
  }, [watchedOriginalPrice, product]);

  useEffect(() => {
    if (product) {
      const existingImages = buildProductGalleryList(
        product.image_url,
        (product as any).images,
        (product as any).image
      );
      setValue("name", product.name);
      setValue("item_code", product.item_code);
      setValue("description", product.description || "");
      setValue("image_url", existingImages[0] || "");
      setValue("images", existingImages);
      setValue("price", (product as any).price ?? 0);
      setValue("original_price", (product as any).original_price ?? undefined);
      setValue("dealer_price", (product as any).dealer_price ?? undefined);
      setValue("dealer_original_price", (product as any).dealer_original_price ?? undefined);
      setValue("category_id", product.category_id);
      setValue("brand_id", product.brand_id || undefined);
      setValue("base_uom_id", product.base_uom_id);
      setValue("location", product.location || "");
      setValue("has_variants", product.has_variants ?? false);
      setValue("is_active", product.is_active ?? true);
      setValue("is_offer", (product as any).is_offer ?? false);
      setValue("is_trending", (product as any).is_trending ?? false);
      setValue("is_new", (product as any).is_new ?? false);
    } else {
      reset({ is_active: true, has_variants: false, image_url: "", images: [], is_offer: false, is_trending: false, is_new: true, location: "" });
      if (isOpen) {
        setShowOpeningStock(false);
        setSupplierId("");
        setOpeningQty(0);
        setUnitCost(0);
        setPaymentType("Cash");
        setAmountPaid(0);
        if (warehouseId) setTargetWarehouseId(warehouseId);
      }
    }
  }, [product, isOpen, reset, setValue, warehouseId]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    try {
      setIsUploading(true);
      const results = await Promise.allSettled(
        files.map((file) => uploadProductImage(file))
      );
      const uploadedUrls: string[] = [];
      let failedCount = 0;

      for (const res of results) {
        if (res.status === "fulfilled") {
          uploadedUrls.push(res.value);
        } else {
          failedCount++;
        }
      }

      if (uploadedUrls.length > 0) {
        const nextImages = buildProductGalleryList(undefined, [
          ...galleryImages,
          ...uploadedUrls,
        ]);
        setValue("images", nextImages);
        setValue("image_url", nextImages[0] || "");
        toast.success(
          uploadedUrls.length === 1
            ? "1 image uploaded successfully"
            : `${uploadedUrls.length} images uploaded successfully`
        );
      }

      if (failedCount > 0) {
        toast.error(`${failedCount} image(s) failed to upload`);
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to upload product images");
    } finally {
      e.target.value = "";
      setIsUploading(false);
    }
  };

  const handleRemoveImage = (urlToRemove: string) => {
    const nextImages = galleryImages.filter((url) => url !== urlToRemove);
    setValue("images", nextImages);
    setValue("image_url", nextImages[0] || "");
  };

  const handleSetCoverImage = (coverUrl: string) => {
    const nextImages = [
      coverUrl,
      ...galleryImages.filter((url) => url !== coverUrl),
    ];
    setValue("images", nextImages);
    setValue("image_url", nextImages[0] || "");
  };

  const onSubmit = async (data: ProductFormData) => {
    try {
      const cleanedImages = buildProductGalleryList(data.image_url, data.images);
      const payload: ProductFormData = {
        ...data,
        item_code: data.item_code.trim(),
        name: data.name.trim(),
        brand_id: data.brand_id ? data.brand_id : null,
        location: data.location?.trim() || null,
        description: data.description?.trim() || null,
        image_url: cleanedImages[0] || null,
        images: cleanedImages,
        price: Number(data.price),
        original_price: Number(data.original_price),
        dealer_price: Number(data.dealer_price),
        dealer_original_price: Number(data.dealer_original_price),
      };

      let savedProduct;
      if (product) {
        savedProduct = await updateProduct.mutateAsync({ id: product.id, ...payload });
        toast.success("Product updated successfully");
      } else {
        savedProduct = await createProduct.mutateAsync(payload);
        toast.success("Product created successfully");
      }
      
      let createdVariation = null;
      if (!payload.has_variants && !product) {
        try {
          createdVariation = await createVariation.mutateAsync({
            product_id: savedProduct.id,
            sku: savedProduct.item_code,
            is_active: true,
          });
        } catch (varErr: any) {
          console.warn("Variation creation with primary SKU failed, trying unique fallback:", varErr);
          const fallbackSku = `${savedProduct.item_code}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
          createdVariation = await createVariation.mutateAsync({
            product_id: savedProduct.id,
            sku: fallbackSku,
            is_active: true,
          });
        }
      }
      
      // Handle Opening Stock, Supplier & Purchase Order
      const targetVarId = createdVariation?.id || savedProduct?.product_variations?.[0]?.id;
      if (!product && showOpeningStock && targetVarId && openingQty > 0) {
        const finalWarehouseId =
          targetWarehouseId || resolveDefaultWarehouse(warehouses)?.id;
        const selectedBinId = findBinIdForLocationValue(
          locationOptions,
          payload.location,
        );
        const uomId = payload.base_uom_id || uoms?.[0]?.id;
        const cost = Number(unitCost || 0);
        const qty = Number(openingQty);
        const totalAmount = qty * cost;

        if (finalWarehouseId && uomId) {
          try {
            let finalSupplierId = supplierId;

            // Handle inline newly created supplier from combobox
            if (finalSupplierId && finalSupplierId.startsWith("NEW:")) {
              const newName = finalSupplierId.substring(4);
              const { data: accounts } = await supabase
                .from("chart_of_accounts")
                .select("id")
                .eq("account_type", "Liability")
                .limit(1);

              const { data: newSupp } = await supabase
                .from("suppliers")
                .insert({
                  name: newName,
                  payable_account_id: accounts?.[0]?.id || null,
                  is_active: true,
                })
                .select()
                .single();

              if (newSupp) {
                finalSupplierId = newSupp.id;
              }
            }

            if (finalSupplierId) {
              const today = new Date().toISOString().split("T")[0];
              const poNumber = `PO-${Date.now()}`;
              const isPaid = paymentType === "Cash";
              const paidVal = isPaid ? totalAmount : Math.min(totalAmount, Math.max(0, Number(amountPaid || 0)));
              const poStatus = (paidVal >= totalAmount && totalAmount > 0) ? "Paid" : "Pending";

              // 1. Create Purchase Order
              const createdPo = await PurchaseOrderService.createOrder(
                {
                  supplier_id: finalSupplierId,
                  po_number: poNumber,
                  order_date: today,
                  status: poStatus,
                },
                [
                  {
                    variation_id: targetVarId,
                    uom_id: uomId,
                    quantity_ordered: qty,
                    unit_price: cost,
                  },
                ]
              );

              // 2. Accounting Post
              try {
                let payableAccountId = undefined;
                const { data: suppData } = await supabase
                  .from("suppliers")
                  .select("payable_account_id")
                  .eq("id", finalSupplierId)
                  .single();
                if (suppData?.payable_account_id) {
                  payableAccountId = suppData.payable_account_id;
                }

                await AccountingEngine.postPurchaseOrder(
                  createdPo.id,
                  createdPo.po_number,
                  totalAmount,
                  paidVal,
                  payableAccountId
                );
              } catch (accError) {
                console.error("Failed to post quick purchase order to accounting:", accError);
              }

              // 3. Purchase Invoice (for Supplier Due Page)
              try {
                const invoiceStatus: "Paid" | "PartiallyPaid" | "Unpaid" =
                  paidVal >= totalAmount && totalAmount > 0
                    ? "Paid"
                    : paidVal > 0
                    ? "PartiallyPaid"
                    : "Unpaid";

                await PurchaseInvoiceService.createInvoice(
                  {
                    supplier_id: finalSupplierId,
                    invoice_number: `BILL-${Date.now()}`,
                    supplier_invoice_number: poNumber,
                    invoice_date: today,
                    due_date: new Date(Date.now() + 30 * 86_400_000).toISOString().split("T")[0],
                    status: invoiceStatus,
                    total_amount: totalAmount,
                    purchase_receipt_id: null,
                  },
                  [
                    {
                      variation_id: targetVarId,
                      quantity_billed: qty,
                      unit_price: cost,
                      amount: totalAmount,
                    },
                  ]
                );
              } catch (invError) {
                console.error("Failed to create purchase invoice for quick sale:", invError);
              }

              // 4. Inbound Stock via InventoryEngine
              await InventoryEngine.processMovement({
                variation_id: targetVarId,
                warehouse_id: finalWarehouseId,
                bin_id: selectedBinId,
                uom_id: uomId,
                quantity: qty,
                unit_cost: cost,
                reference_type: "PURCHASE_ORDER",
                reference_id: createdPo.id,
              });

              toast.success(`Purchased ${qty} items from supplier and added to stock`);
            } else {
              // Direct stock adjustment without supplier
              await InventoryEngine.adjustStock({
                variation_id: targetVarId,
                warehouse_id: finalWarehouseId,
                bin_id: selectedBinId,
                uom_id: uomId,
                quantity: qty,
                unit_cost: cost,
                reason: "Initial Stock (Quick Sale Creation)",
              });

              toast.success(`Injected ${qty} opening stock into warehouse`);
            }

            await queryClient.invalidateQueries({ queryKey: ["stock-balances"] });
            await queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
            await queryClient.invalidateQueries({ queryKey: ["purchase-invoices"] });
            await queryClient.invalidateQueries({ queryKey: ["suppliers"] });
            await queryClient.invalidateQueries({ queryKey: ["trial-balance"] });
          } catch (stockErr: any) {
            console.error("Failed to inject opening stock:", stockErr);
            toast.warning(`Product created, but stock adjustment failed: ${stockErr?.message || "Unknown error"}`);
          }
        }
      }
      
      await queryClient.invalidateQueries({ queryKey: ["products"] });

      if (onSuccess) {
        onSuccess(savedProduct, createdVariation);
      }
      onOpenChange(false);
    } catch (error: any) {
      console.error("Failed to save product:", error);
      const msg =
        error?.message ||
        error?.error_description ||
        (typeof error === "string" ? error : "Failed to save product");
      toast.error(`Failed to save product: ${msg}`);
    }
  };

  const handleAddVariation = async () => {
    if (!product) return;
    try {
      await createVariation.mutateAsync({
        product_id: product.id,
        is_active: true,
      });
      toast.success("Variation added");
    } catch (error: any) {
      toast.error(error?.message || "Failed to add variation");
    }
  };

  const handleDeleteVariation = async (id: string) => {
    try {
      await deleteVariation.mutateAsync(id);
      toast.success("Variation deleted");
    } catch (error: any) {
      toast.error(error?.message || "Failed to delete variation");
    }
  };

  const handleQuickCreateCategory = async (values: Record<string, string>) => {
    const slug = values.name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    const created = await createCategory.mutateAsync({
      name: values.name.trim(),
      slug,
      is_active: true,
      parent_id: null,
    });
    setValue("category_id", (created as any).id);
    toast.success(`Category "${values.name}" created`);
  };

  const handleQuickCreateBrand = async (values: Record<string, string>) => {
    const created = await createBrand.mutateAsync({
      name: values.name.trim(),
      description: values.description?.trim() || null,
      is_active: true,
    });
    setValue("brand_id", (created as any).id);
    toast.success(`Brand "${values.name}" created`);
  };

  const handleQuickCreateUOM = async (values: Record<string, string>) => {
    const created = await createUOM.mutateAsync({
      name: values.name.trim(),
      abbreviation: values.abbreviation.trim(),
    });
    setValue("base_uom_id", (created as any).id);
    toast.success(`UOM "${values.name}" created`);
  };

  const [isCreatingLocation, setIsCreatingLocation] = useState(false);

  const handleQuickCreateLocation = async (values: Record<string, string>) => {
    if (!resolvedDefaultWarehouseId) {
      toast.error("No active warehouse found to attach location.");
      return;
    }
    setIsCreatingLocation(true);
    try {
      const code = values.code.trim();
      const name = values.name.trim();
      const created = await createZone({
        warehouse_id: resolvedDefaultWarehouseId,
        code,
        name,
      });
      const label = `${created.name} (${created.code})`;
      setValue("location", label);
    } finally {
      setIsCreatingLocation(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-6">
        <DialogHeader className="pb-2">
          <DialogTitle>{product ? "Edit Product" : "Create Product"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-2 pb-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Label>Product Images (Card + Details Gallery)</Label>
                <p className="text-xs text-muted-foreground">
                  The first image shows on the product card; all images show in the product details gallery.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Label
                  htmlFor="product-image-upload"
                  className="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-input bg-background hover:bg-accent text-xs font-medium transition-colors"
                >
                  {isUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {isUploading
                    ? "Uploading..."
                    : galleryImages.length > 0
                      ? "Add More Images"
                      : "Upload Images"}
                </Label>
                <input
                  id="product-image-upload"
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleImageUpload}
                  disabled={isUploading}
                />
              </div>
            </div>

            {galleryImages.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                {galleryImages.map((url, idx) => {
                  const isCover = idx === 0;
                  return (
                    <div
                      key={url}
                      className={`group relative aspect-square rounded-lg border bg-accent/30 overflow-hidden ${
                        isCover
                          ? "border-primary ring-2 ring-primary/20"
                          : "border-border"
                      }`}
                    >
                      <img
                        src={url}
                        alt={`Product image ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      {isCover ? (
                        <span className="absolute top-1.5 left-1.5 bg-primary text-primary-foreground text-[10px] font-semibold px-1.5 py-0.5 rounded shadow-sm flex items-center gap-1">
                          <Star className="w-2.5 h-2.5 fill-current" /> Card
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetCoverImage(url)}
                          className="absolute bottom-1.5 left-1.5 right-1.5 bg-black/70 text-white text-[10px] font-medium py-0.5 px-1.5 rounded opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/90 text-center"
                          title="Use as primary product card image"
                        >
                          Set Card Cover
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(url)}
                        className="absolute top-1.5 right-1.5 bg-black/65 text-white rounded-full p-1 hover:bg-destructive transition-colors"
                        title="Remove image"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
                <Label
                  htmlFor="product-image-upload"
                  className="cursor-pointer aspect-square rounded-lg border-2 border-dashed border-border hover:border-primary/60 bg-muted/20 hover:bg-muted/40 flex flex-col items-center justify-center gap-1 text-muted-foreground hover:text-primary transition-colors"
                >
                  {isUploading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Plus className="w-5 h-5" />
                  )}
                  <span className="text-[11px] font-medium">Add</span>
                </Label>
              </div>
            ) : (
              <Label
                htmlFor="product-image-upload"
                className="cursor-pointer border-2 border-dashed border-border hover:border-primary/50 rounded-lg p-6 flex flex-col items-center justify-center gap-2 bg-muted/20 hover:bg-muted/30 transition-colors"
              >
                <div className="w-10 h-10 rounded-full bg-background border flex items-center justify-center">
                  {isUploading ? (
                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-muted-foreground" />
                  )}
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-foreground">
                    Click to select one or multiple images
                  </p>
                  <p className="text-xs text-muted-foreground">
                    PNG, JPG, WEBP up to 5MB each. Select multiple files at once.
                  </p>
                </div>
              </Label>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>
                Item Code <span className="text-red-500 font-bold ml-0.5">*</span>
              </Label>
              <Input {...register("item_code")} placeholder="e.g. PRD-001" disabled={!!product} />
              {errors.item_code && (
                <p className="text-xs text-red-500 mt-1">{errors.item_code.message}</p>
              )}
            </div>
            <div>
              <Label>
                Name <span className="text-red-500 font-bold ml-0.5">*</span>
              </Label>
              <Input {...register("name")} placeholder="e.g. Premium Oil Filter" />
              {errors.name && (
                <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <Label>
                Price (OMR) <span className="text-red-500 font-bold ml-0.5">*</span>
              </Label>
              <Input
                type="number"
                step="0.001"
                min="0"
                {...register("price", { valueAsNumber: true })}
                placeholder="e.g. 15.000"
              />
              {errors.price && (
                <p className="text-xs text-red-500 mt-1">{errors.price.message}</p>
              )}
            </div>
            <div>
              <Label>
                Original Price <span className="text-red-500 font-bold ml-0.5">*</span>
              </Label>
              <Input
                type="number"
                step="0.001"
                min="0"
                {...register("original_price", { valueAsNumber: true })}
                placeholder="e.g. 20.000"
              />
              {errors.original_price && (
                <p className="text-xs text-red-500 mt-1">{errors.original_price.message}</p>
              )}
            </div>
            <div>
              <Label>
                Dealer Price <span className="text-red-500 font-bold ml-0.5">*</span>
              </Label>
              <Input
                type="number"
                step="0.001"
                min="0"
                {...register("dealer_price", { valueAsNumber: true })}
                placeholder="e.g. 12.000"
              />
              {errors.dealer_price && (
                <p className="text-xs text-red-500 mt-1">{errors.dealer_price.message}</p>
              )}
            </div>
            <div>
              <Label>
                Dealer Orig. Price <span className="text-red-500 font-bold ml-0.5">*</span>
              </Label>
              <Input
                type="number"
                step="0.001"
                min="0"
                {...register("dealer_original_price", { valueAsNumber: true })}
                placeholder="e.g. 18.000"
              />
              {errors.dealer_original_price && (
                <p className="text-xs text-red-500 mt-1">{errors.dealer_original_price.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>
                Category <span className="text-red-500 font-bold ml-0.5">*</span>
              </Label>
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <SearchableSelect
                    options={(categories || []).map((c) => ({
                      value: c.id,
                      label: c.name,
                    }))}
                    value={watch("category_id") || ""}
                    onValueChange={(val) =>
                      setValue("category_id", val, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    placeholder="Select Category"
                    searchPlaceholder="Search category..."
                  />
                  {errors.category_id && (
                    <p className="text-xs text-red-500 mt-1">{errors.category_id.message}</p>
                  )}
                </div>
                <QuickCreatePopover
                  label="Category"
                  fields={[{ name: "name", placeholder: "e.g. Engine Parts", required: true }]}
                  isLoading={createCategory.isPending}
                  onSave={handleQuickCreateCategory}
                />
              </div>
            </div>
            <div>
              <Label>Brand</Label>
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <SearchableSelect
                    options={(brands || []).map((b) => ({
                      value: b.id,
                      label: b.name,
                    }))}
                    value={watch("brand_id") || ""}
                    onValueChange={(val) =>
                      setValue("brand_id", val || null, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    placeholder="Select Brand (Optional)"
                    searchPlaceholder="Search brand..."
                    allowClear
                    clearValue=""
                  />
                  {errors.brand_id && (
                    <p className="text-xs text-red-500 mt-1">{errors.brand_id.message}</p>
                  )}
                </div>
                <QuickCreatePopover
                  label="Brand"
                  fields={[
                    { name: "name", placeholder: "e.g. Toyota", required: true },
                    { name: "description", placeholder: "Description (optional)", required: false },
                  ]}
                  isLoading={createBrand.isPending}
                  onSave={handleQuickCreateBrand}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>
                Base Unit of Measure <span className="text-red-500 font-bold ml-0.5">*</span>
              </Label>
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <SearchableSelect
                    options={(uoms || []).map((u) => ({
                      value: u.id,
                      label: `${u.name} (${u.abbreviation})`,
                    }))}
                    value={watch("base_uom_id") || ""}
                    onValueChange={(val) =>
                      setValue("base_uom_id", val, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    placeholder="Select UOM"
                    searchPlaceholder="Search UOM..."
                  />
                  {errors.base_uom_id && (
                    <p className="text-xs text-red-500 mt-1">{errors.base_uom_id.message}</p>
                  )}
                </div>
                <QuickCreatePopover
                  label="UOM"
                  fields={[
                    { name: "name", placeholder: "e.g. Piece", required: true },
                    { name: "abbreviation", placeholder: "e.g. pcs", required: true },
                  ]}
                  isLoading={createUOM.isPending}
                  onSave={handleQuickCreateUOM}
                />
              </div>
            </div>

            <div>
              <Label>Storage Location (Zone / Bin)</Label>
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <LocationCombobox
                    options={locationOptions}
                    value={watchedLocation}
                    onChange={(val) =>
                      setValue("location", val, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    placeholder="Search or select location (Optional)"
                  />
                  {locationOptions.length === 0 && (
                    <p className="text-[11px] text-muted-foreground mt-1">
                      No locations yet — click + to create a zone, or manage bins in Zones &amp; Locations.
                    </p>
                  )}
                </div>
                <QuickCreatePopover
                  label="Zone Location"
                  fields={[
                    { name: "code", placeholder: "e.g. Z1 or R-A1", required: true },
                    { name: "name", placeholder: "e.g. Shelf A1", required: true },
                  ]}
                  isLoading={isCreatingLocation}
                  onSave={handleQuickCreateLocation}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <div className="flex items-center space-x-2">
              <Switch
                checked={watch("has_variants")}
                onCheckedChange={(val) => setValue("has_variants", val)}
                disabled={!!product}
              />
              <Label>Has Variants</Label>
            </div>
            <div className="flex items-center space-x-2">
              <Switch
                checked={watch("is_active")}
                onCheckedChange={(val) => setValue("is_active", val)}
              />
              <Label>Active</Label>
            </div>
            <div className="flex items-center space-x-2">
              <Switch
                checked={watch("is_offer")}
                onCheckedChange={(val) => setValue("is_offer", val)}
              />
              <Label>Special Offer</Label>
            </div>
            <div className="flex items-center space-x-2">
              <Switch
                checked={watch("is_trending")}
                onCheckedChange={(val) => setValue("is_trending", val)}
              />
              <Label>Trending</Label>
            </div>
            <div className="flex items-center space-x-2">
              <Switch
                checked={watch("is_new")}
                onCheckedChange={(val) => setValue("is_new", val)}
              />
              <Label>New Arrival</Label>
            </div>
          </div>

          <div>
            <Label>Description</Label>
            <Input {...register("description")} placeholder="Optional product description" />
            {errors.description && (
              <p className="text-xs text-red-500 mt-1">{errors.description.message}</p>
            )}
          </div>
          {!product && !showOpeningStock && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowOpeningStock(true)}
                className="w-full flex items-center justify-between p-3 rounded-lg border border-dashed border-primary/40 bg-primary/5 hover:bg-primary/10 transition-colors text-left group"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    <Package className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-foreground flex items-center gap-2">
                      <span>Opening Stock & Supplier Purchase</span>
                      <span className="text-[10px] font-normal text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                        Optional
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Click to add initial inventory quantity, purchase cost, or supplier details
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-xs font-medium text-primary">
                  <Plus className="w-4 h-4" />
                  <span>Add Stock</span>
                </div>
              </button>
            </div>
          )}

          {!product && showOpeningStock && (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 space-y-4 shadow-sm animate-in fade-in-50 duration-200">
              <div className="flex items-center justify-between pb-2 border-b border-primary/10">
                <div className="flex items-center gap-2">
                  <Package className="w-5 h-5 text-primary" />
                  <div>
                    <h4 className="text-sm font-semibold text-foreground">
                      Opening Stock & Supplier Purchase
                    </h4>
                    <p className="text-xs text-muted-foreground">
                      Add initial stock and automatically record purchase & supplier account balance.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {quickSaleMode && (
                    <span className="text-xs font-medium px-2 py-0.5 rounded bg-primary/10 text-primary">
                      Quick Sale Mode
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowOpeningStock(false);
                      setOpeningQty(0);
                    }}
                    className="h-7 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 px-2 gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Hide</span>
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-medium">
                    Opening Stock Quantity
                  </Label>
                  <Input
                    type="number"
                    min="0"
                    value={openingQty === 0 ? "" : openingQty}
                    onChange={(e) => setOpeningQty(Math.max(0, Number(e.target.value)))}
                    placeholder="0 (No opening stock)"
                    className="h-9 text-center font-medium"
                  />
                  <span className="text-[10px] text-muted-foreground">
                    Leave empty / 0 for negative stock sale
                  </span>
                </div>

                <div>
                  <Label className="text-xs font-medium">
                    Unit Purchase Cost (OMR) <span className="text-primary font-bold">*</span>
                  </Label>
                  <Input
                    type="number"
                    step="0.001"
                    min="0"
                    value={unitCost === 0 ? "" : unitCost}
                    onChange={(e) => setUnitCost(Math.max(0, Number(e.target.value)))}
                    placeholder="e.g. 10.000"
                    className="h-9 text-right font-medium"
                  />
                  <span className="text-[10px] text-muted-foreground">
                    Used for FIFO stock valuation
                  </span>
                </div>
              </div>

              {/* Supplier & Payment Details */}
              <div className="pt-2 border-t border-primary/10 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <Label className="text-xs font-medium">Supplier (Optional)</Label>
                    <SupplierCombobox
                      suppliers={suppliers || []}
                      value={supplierId}
                      onChange={(val) => setSupplierId(val)}
                    />
                    <span className="text-[10px] text-muted-foreground">
                      Select or quick-create supplier to track Purchase Order & due balance
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-2 rounded-md bg-background border text-xs">
                    <span className="text-muted-foreground">Total Purchase Cost:</span>
                    <span className="font-bold text-foreground text-sm">
                      OMR {(Number(openingQty || 0) * Number(unitCost || 0)).toFixed(3)}
                    </span>
                  </div>
                </div>

                {supplierId && (
                  <div className="p-3 rounded-md bg-background border space-y-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold">Payment Status</Label>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={paymentType === "Cash" ? "default" : "outline"}
                          className="h-7 text-xs px-3"
                          onClick={() => {
                            setPaymentType("Cash");
                            setAmountPaid(Number(openingQty || 0) * Number(unitCost || 0));
                          }}
                        >
                          Cash (Fully Paid)
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={paymentType === "Credit" ? "default" : "outline"}
                          className="h-7 text-xs px-3"
                          onClick={() => {
                            setPaymentType("Credit");
                            setAmountPaid(0);
                          }}
                        >
                          Credit / Pay Later
                        </Button>
                      </div>
                    </div>

                    {paymentType === "Credit" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t text-xs">
                        <div>
                          <Label className="text-xs font-medium">Amount Paid Now (OMR)</Label>
                          <Input
                            type="number"
                            step="0.001"
                            min="0"
                            max={Number(openingQty || 0) * Number(unitCost || 0)}
                            value={amountPaid === 0 ? "" : amountPaid}
                            onChange={(e) => setAmountPaid(Math.max(0, Number(e.target.value)))}
                            placeholder="0.000 (Pay full later)"
                            className="h-8 text-right mt-1"
                          />
                        </div>
                        <div className="flex flex-col justify-end p-2 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40">
                          <span className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                            Supplier Due Balance:
                          </span>
                          <span className="text-sm font-bold text-amber-900 dark:text-amber-200">
                            OMR{" "}
                            {Math.max(
                              0,
                              Number(openingQty || 0) * Number(unitCost || 0) - Number(amountPaid || 0)
                            ).toFixed(3)}
                          </span>
                          <span className="text-[10px] text-amber-700 dark:text-amber-400">
                            Will appear in Supplier Due page
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="pt-2 pb-2">
            <Button
              type="submit"
              className="w-full h-10 font-semibold"
              disabled={createProduct.isPending || updateProduct.isPending}
            >
              {(createProduct.isPending || updateProduct.isPending) && (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              )}
              {product ? "Update Product" : "Create Product"}
            </Button>
          </div>
        </form>

        {product && product.has_variants && (
          <div className="mt-8 pt-6 border-t border-border">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Product Variations</h3>
              <Button size="sm" onClick={handleAddVariation} disabled={createVariation.isPending}>
                <Plus className="w-4 h-4 mr-2" /> Add Variation
              </Button>
            </div>
            
            <div className="border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>SKU</TableHead>
                    <TableHead>Barcode</TableHead>
                    <TableHead>Weight</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {product.variations?.map((variant) => (
                    <TableRow key={variant.id}>
                      <TableCell className="font-mono text-sm">{variant.sku}</TableCell>
                      <TableCell className="font-mono text-sm">{variant.barcode || '—'}</TableCell>
                      <TableCell>{variant.weight || '—'}</TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs ${variant.is_active ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
                          {variant.is_active ? "Active" : "Inactive"}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteVariation(variant.id)}
                        >
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {(!product.variations || product.variations.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-4 text-muted-foreground">
                        No variations found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
