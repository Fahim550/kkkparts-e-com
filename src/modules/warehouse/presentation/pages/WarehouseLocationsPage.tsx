import React, { useEffect, useState } from "react";
import { useDefaultWarehouse } from "../hooks/useWarehouses";
import { useWarehouseLocations } from "../hooks/useWarehouseLocations";
import { WarehouseZone, WarehouseBin } from "../../domain/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  WarehouseZoneSchema,
  WarehouseBinSchema,
} from "../../domain/validations";
import { z } from "zod";
import { Loader2, Plus, Edit, Trash2, FolderTree } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm-dialog";

type ZoneFormData = z.infer<typeof WarehouseZoneSchema>;
type BinFormData = z.infer<typeof WarehouseBinSchema>;

export default function WarehouseLocationsPage() {
  const confirm = useConfirm();
  const { defaultWarehouse, defaultWarehouseId, isLoading: isLoadingWarehouses } =
    useDefaultWarehouse();

  const {
    zones,
    isLoadingZones,
    createZone,
    updateZone,
    deleteZone,
    createBin,
    updateBin,
    deleteBin,
  } = useWarehouseLocations(defaultWarehouseId);

  const [isZoneOpen, setIsZoneOpen] = useState(false);
  const [isBinOpen, setIsBinOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<WarehouseZone | null>(null);
  const [editingBin, setEditingBin] = useState<WarehouseBin | null>(null);

  const zoneForm = useForm<ZoneFormData>({
    resolver: zodResolver(WarehouseZoneSchema),
    defaultValues: {
      warehouse_id: defaultWarehouseId,
    },
  });

  useEffect(() => {
    if (defaultWarehouseId) {
      zoneForm.setValue("warehouse_id", defaultWarehouseId);
    }
  }, [defaultWarehouseId, zoneForm]);

  const binForm = useForm<BinFormData>({
    resolver: zodResolver(WarehouseBinSchema),
  });

  const onZoneSubmit = async (data: ZoneFormData) => {
    try {
      const payload = {
        ...data,
        warehouse_id: data.warehouse_id || defaultWarehouseId,
      };
      if (editingZone) {
        await updateZone({ id: editingZone.id, ...payload });
      } else {
        await createZone(payload);
      }
      setIsZoneOpen(false);
      zoneForm.reset({ warehouse_id: defaultWarehouseId, code: "", name: "" });
      setEditingZone(null);
    } catch {
      // Error toast is already displayed by useWarehouseLocations mutation onError handler
    }
  };

  const onBinSubmit = async (data: BinFormData) => {
    try {
      const payload: BinFormData = {
        ...data,
        barcode: data.barcode?.trim() ? data.barcode.trim() : null,
      };
      if (editingBin) {
        await updateBin({ id: editingBin.id, ...payload });
      } else {
        await createBin(payload);
      }
      setIsBinOpen(false);
      binForm.reset();
      setEditingBin(null);
    } catch {
      // Error toast is already displayed by useWarehouseLocations mutation onError handler
    }
  };

  const openAddBin = (zoneId: string) => {
    setEditingBin(null);
    binForm.reset({
      zone_id: zoneId,
      code: "",
      name: "",
      barcode: "",
    });
    setIsBinOpen(true);
  };

  if (isLoadingWarehouses)
    return (
      <div className="p-8 flex justify-center">
        <Loader2 className="animate-spin w-8 h-8" />
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Zones &amp; Locations
          </h1>
          <p className="text-sm text-muted-foreground">
            Organize storage zones, shelves, and bin locations
            {defaultWarehouse?.name ? ` in ${defaultWarehouse.name}` : ""}.
          </p>
        </div>
        {defaultWarehouse && (
          <Badge variant="secondary" className="w-fit text-xs font-medium">
            {defaultWarehouse.name}
            {defaultWarehouse.code ? ` (${defaultWarehouse.code})` : ""}
          </Badge>
        )}
      </div>

      {!defaultWarehouseId ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No active warehouse found. Please ensure a default warehouse exists in the database.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Zones &amp; Bins</CardTitle>
            <Dialog
              open={isZoneOpen}
              onOpenChange={(open) => {
                setIsZoneOpen(open);
                if (open && !editingZone) {
                  zoneForm.reset({
                    warehouse_id: defaultWarehouseId,
                    code: "",
                    name: "",
                  });
                }
                if (!open) {
                  zoneForm.reset({
                    warehouse_id: defaultWarehouseId,
                    code: "",
                    name: "",
                  });
                  setEditingZone(null);
                }
              }}
            >
              <DialogTrigger asChild>
                <Button>
                  <Plus className="w-4 h-4 mr-2" /> Add Zone
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>
                    {editingZone ? "Edit Zone" : "Create New Zone"}
                  </DialogTitle>
                </DialogHeader>
                <form
                  onSubmit={zoneForm.handleSubmit(onZoneSubmit)}
                  className="space-y-4"
                >
                  <input
                    type="hidden"
                    {...zoneForm.register("warehouse_id")}
                  />
                  <div>
                    <Label>Code</Label>
                    <Input
                      {...zoneForm.register("code")}
                      placeholder="e.g. Z1"
                    />
                    {zoneForm.formState.errors.code && (
                      <p className="text-xs text-red-500 mt-1">
                        {zoneForm.formState.errors.code.message}
                      </p>
                    )}
                  </div>
                  <div>
                    <Label>Name</Label>
                    <Input
                      {...zoneForm.register("name")}
                      placeholder="e.g. Zone 1"
                    />
                    {zoneForm.formState.errors.name && (
                      <p className="text-xs text-red-500 mt-1">
                        {zoneForm.formState.errors.name.message}
                      </p>
                    )}
                  </div>
                  <Button type="submit" className="w-full" disabled={zoneForm.formState.isSubmitting}>
                    {zoneForm.formState.isSubmitting && (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    )}
                    {editingZone ? "Update" : "Create"}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent>
            {isLoadingZones ? (
              <div className="flex justify-center p-4">
                <Loader2 className="animate-spin w-6 h-6" />
              </div>
            ) : (
              <div className="space-y-6">
                {zones?.map((zone) => (
                  <div
                    key={zone.id}
                    className="border rounded-md p-4 bg-muted/20"
                  >
                    <div className="flex justify-between items-center mb-4">
                      <div className="flex items-center gap-2">
                        <FolderTree className="w-5 h-5 text-primary" />
                        <h3 className="font-semibold text-lg">
                          {zone.name}{" "}
                          <span className="text-muted-foreground text-sm">
                            ({zone.code})
                          </span>
                        </h3>
                      </div>
                      <div className="space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openAddBin(zone.id)}
                        >
                          <Plus className="w-4 h-4 mr-2" /> Add Bin
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setEditingZone(zone);
                            zoneForm.setValue(
                              "warehouse_id",
                              zone.warehouse_id,
                            );
                            zoneForm.setValue("code", zone.code);
                            zoneForm.setValue("name", zone.name);
                            setIsZoneOpen(true);
                          }}
                        >
                          <Edit className="w-4 h-4 text-blue-500" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={async () => {
                            const ok = await confirm({
                              title: "Delete Warehouse Zone?",
                              description: `Are you sure you want to delete zone "${zone.name}"?`,
                              confirmText: "Delete Zone",
                              variant: "destructive",
                            });
                            if (!ok) return;
                            try {
                              await deleteZone(zone.id);
                            } catch {
                              // Error toast is handled by useWarehouseLocations
                            }
                          }}
                        >
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                      </div>
                    </div>

                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Code</TableHead>
                          <TableHead>Name</TableHead>
                          <TableHead>Barcode</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {zone.bins?.map((bin) => (
                          <TableRow key={bin.id}>
                            <TableCell className="font-medium">
                              {bin.code}
                            </TableCell>
                            <TableCell>{bin.name}</TableCell>
                            <TableCell>{bin.barcode}</TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  setEditingBin(bin);
                                  binForm.setValue("zone_id", bin.zone_id);
                                  binForm.setValue("code", bin.code);
                                  binForm.setValue("name", bin.name);
                                  binForm.setValue(
                                    "barcode",
                                    bin.barcode || "",
                                  );
                                  setIsBinOpen(true);
                                }}
                              >
                                <Edit className="w-4 h-4 text-blue-500" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={async () => {
                                  const ok = await confirm({
                                    title: "Delete Warehouse Bin?",
                                    description: `Are you sure you want to delete bin "${bin.name}"?`,
                                    confirmText: "Delete Bin",
                                    variant: "destructive",
                                  });
                                  if (!ok) return;
                                  try {
                                    await deleteBin(bin.id);
                                  } catch {
                                    // Error toast is handled by useWarehouseLocations
                                  }
                                }}
                              >
                                <Trash2 className="w-4 h-4 text-red-500" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                        {(!zone.bins || zone.bins.length === 0) && (
                          <TableRow>
                            <TableCell
                              colSpan={4}
                              className="text-center py-4 text-muted-foreground"
                            >
                              No bins found in this zone.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                ))}
                {(!zones || zones.length === 0) && (
                  <div className="text-center py-8 text-muted-foreground">
                    No zones configured for this warehouse.
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Bin Dialog */}
      <Dialog
        open={isBinOpen}
        onOpenChange={(open) => {
          setIsBinOpen(open);
          if (!open) {
            binForm.reset();
            setEditingBin(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingBin ? "Edit Bin" : "Create New Bin"}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={binForm.handleSubmit(onBinSubmit)}
            className="space-y-4"
          >
            <input type="hidden" {...binForm.register("zone_id")} />
            <div>
              <Label>Code</Label>
              <Input {...binForm.register("code")} placeholder="e.g. B1" />
              {binForm.formState.errors.code && (
                <p className="text-xs text-red-500 mt-1">
                  {binForm.formState.errors.code.message}
                </p>
              )}
            </div>
            <div>
              <Label>Name</Label>
              <Input {...binForm.register("name")} placeholder="e.g. Bin 1" />
              {binForm.formState.errors.name && (
                <p className="text-xs text-red-500 mt-1">
                  {binForm.formState.errors.name.message}
                </p>
              )}
            </div>
            <div>
              <Label>Barcode (Optional)</Label>
              <Input {...binForm.register("barcode")} />
            </div>
            <Button type="submit" className="w-full" disabled={binForm.formState.isSubmitting}>
              {binForm.formState.isSubmitting && (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              )}
              {editingBin ? "Update" : "Create"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
