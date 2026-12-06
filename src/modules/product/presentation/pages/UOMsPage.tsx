import React, { useState } from "react";
import {
  useUOMs,
  useCreateUOM,
  useUpdateUOM,
  useDeleteUOM,
} from "../hooks/useUOMs";
import { UOM } from "../../domain/types";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { UOMSchema } from "../../domain/schemas";
import { z } from "zod";
import { Loader2, Plus, Edit, Trash2, RefreshCw } from "lucide-react";
import { Label } from "@/components/ui/label";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { toast } from "sonner";

type UOMFormData = z.infer<typeof UOMSchema>;

export default function UOMsPage() {
  const confirm = useConfirm();
  const { data: uoms, isLoading, isError, refetch } = useUOMs();
  const createUOM = useCreateUOM();
  const updateUOM = useUpdateUOM();
  const deleteUOM = useDeleteUOM();

  const [isOpen, setIsOpen] = useState(false);
  const [editingUOM, setEditingUOM] = useState<UOM | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<UOMFormData>({
    resolver: zodResolver(UOMSchema),
  });

  const onSubmit = async (data: UOMFormData) => {
    try {
      if (editingUOM) {
        await updateUOM.mutateAsync({ id: editingUOM.id, ...data });
        toast.success(`Unit "${data.name}" updated.`);
      } else {
        await createUOM.mutateAsync(data);
        toast.success(`Unit "${data.name}" created.`);
      }
      setIsOpen(false);
      reset();
      setEditingUOM(null);
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, "Failed to save UOM."));
    }
  };

  const handleEdit = (uom: UOM) => {
    setEditingUOM(uom);
    setValue("name", uom.name);
    setValue("abbreviation", uom.abbreviation);
    setIsOpen(true);
  };

  const handleDelete = async (id: string) => {
    const confirmed = await confirm({
      title: "Delete Unit of Measure?",
      description: "Are you sure you want to delete this unit of measure? This action cannot be undone.",
      confirmText: "Delete UOM",
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      await deleteUOM.mutateAsync(id);
      toast.success("Unit of measure deleted.");
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, "Failed to delete UOM."));
    }
  };

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (!open) {
      reset();
      setEditingUOM(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold tracking-tight">
          Units of Measure (UOM)
        </h1>
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-2" /> Add UOM
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingUOM ? "Edit UOM" : "Create New UOM"}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <Label>Name</Label>
                <Input {...register("name")} placeholder="e.g. Kilogram" />
                {errors.name && (
                  <p className="text-sm text-red-500 mt-1">
                    {errors.name.message}
                  </p>
                )}
              </div>
              <div>
                <Label>Abbreviation</Label>
                <Input {...register("abbreviation")} placeholder="e.g. KG" />
                {errors.abbreviation && (
                  <p className="text-sm text-red-500 mt-1">
                    {errors.abbreviation.message}
                  </p>
                )}
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={createUOM.isPending || updateUOM.isPending}
              >
                {(createUOM.isPending || updateUOM.isPending) && (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                )}
                {editingUOM ? "Update" : "Create"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="border rounded-md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Abbreviation</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={`skeleton-${i}`} className="animate-pulse">
                  <TableCell><div className="h-4 w-32 bg-muted/60 rounded" /></TableCell>
                  <TableCell><div className="h-4 w-16 bg-muted/50 rounded" /></TableCell>
                  <TableCell className="text-right">
                    <div className="h-8 w-16 bg-muted/60 rounded ml-auto" />
                  </TableCell>
                </TableRow>
              ))
            ) : isError ? (
              <TableRow>
                <TableCell colSpan={3} className="text-center py-8">
                  <p className="text-sm text-destructive font-medium mb-3">
                    Failed to load units of measure. Please check your network.
                  </p>
                  <Button variant="outline" size="sm" onClick={() => refetch()}>
                    <RefreshCw className="w-3.5 h-3.5 mr-2" /> Try Again
                  </Button>
                </TableCell>
              </TableRow>
            ) : (
              uoms?.map((uom) => (
                <TableRow key={uom.id}>
                  <TableCell className="font-medium">{uom.name}</TableCell>
                  <TableCell>{uom.abbreviation}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleEdit(uom)}
                    >
                      <Edit className="w-4 h-4 text-blue-500" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(uom.id)}
                    >
                      <Trash2 className="w-4 h-4 text-red-500" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
            {!isLoading && !isError && (!uoms || uoms.length === 0) && (
              <TableRow>
                <TableCell
                  colSpan={3}
                  className="text-center py-8 text-muted-foreground"
                >
                  No Units of Measure found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
