import React, { useState } from "react";
import {
  useAttributesWithValues,
  useCreateAttribute,
  useUpdateAttribute,
  useDeleteAttribute,
  useCreateAttributeValue,
  useDeleteAttributeValue,
} from "../hooks/useAttributes";
import {
  Attribute,
  AttributeWithValues,
  CreateAttributeValueDTO,
} from "../../domain/types";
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
import { AttributeSchema } from "../../domain/schemas";
import { z } from "zod";
import { Loader2, Plus, Edit, Trash2, Tag as TagIcon, RefreshCw } from "lucide-react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { toast } from "sonner";

type AttributeFormData = z.infer<typeof AttributeSchema>;

export default function AttributesPage() {
  const confirm = useConfirm();
  const { data: attributes, isLoading, isError, refetch } = useAttributesWithValues();
  const createAttribute = useCreateAttribute();
  const updateAttribute = useUpdateAttribute();
  const deleteAttribute = useDeleteAttribute();
  const createValue = useCreateAttributeValue();
  const deleteValue = useDeleteAttributeValue();

  const [isOpen, setIsOpen] = useState(false);
  const [editingAttr, setEditingAttr] = useState<Attribute | null>(null);

  const [valueDialogOpen, setValueDialogOpen] = useState(false);
  const [activeAttrId, setActiveAttrId] = useState<string | null>(null);
  const [newValue, setNewValue] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<AttributeFormData>({
    resolver: zodResolver(AttributeSchema),
    defaultValues: { display_type: "select" },
  });

  const onSubmit = async (data: AttributeFormData) => {
    try {
      if (editingAttr) {
        await updateAttribute.mutateAsync({ id: editingAttr.id, ...data });
        toast.success(`Attribute "${data.name}" updated.`);
      } else {
        await createAttribute.mutateAsync(data);
        toast.success(`Attribute "${data.name}" created.`);
      }
      setIsOpen(false);
      reset();
      setEditingAttr(null);
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, "Failed to save attribute."));
    }
  };

  const handleEdit = (attr: Attribute) => {
    setEditingAttr(attr);
    setValue("name", attr.name);
    setValue("display_type", attr.display_type);
    setIsOpen(true);
  };

  const handleDelete = async (id: string) => {
    const confirmed = await confirm({
      title: "Delete Attribute?",
      description: "Are you sure you want to delete this attribute and all of its values?",
      confirmText: "Delete Attribute",
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      await deleteAttribute.mutateAsync(id);
      toast.success("Attribute deleted.");
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, "Failed to delete attribute."));
    }
  };

  const handleAddValue = async () => {
    if (!activeAttrId || !newValue.trim()) return;
    try {
      await createValue.mutateAsync({
        attribute_id: activeAttrId,
        value: newValue.trim(),
      });
      toast.success(`Value "${newValue.trim()}" added.`);
      setNewValue("");
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, "Failed to add attribute value."));
    }
  };

  const handleDeleteValue = async (valueId: string) => {
    const confirmed = await confirm({
      title: "Delete Attribute Value?",
      description: "Are you sure you want to remove this value?",
      confirmText: "Delete Value",
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      await deleteValue.mutateAsync(valueId);
      toast.success("Attribute value removed.");
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, "Failed to remove attribute value."));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold tracking-tight">
          Product Attributes
        </h1>
        <Dialog
          open={isOpen}
          onOpenChange={(open) => {
            setIsOpen(open);
            if (!open) {
              reset();
              setEditingAttr(null);
            }
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-2" /> Add Attribute
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingAttr ? "Edit Attribute" : "Create New Attribute"}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <Label>Name</Label>
                <Input {...register("name")} placeholder="e.g. Color, Size" />
                {errors.name && (
                  <p className="text-sm text-red-500 mt-1">
                    {errors.name.message}
                  </p>
                )}
              </div>
              <div>
                <Label>Display Type</Label>
                <Select
                  onValueChange={(val) => setValue("display_type", val)}
                  defaultValue="select"
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select display type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="select">Dropdown Select</SelectItem>
                    <SelectItem value="radio">Radio Buttons</SelectItem>
                    <SelectItem value="color">Color Swatch</SelectItem>
                    <SelectItem value="button">Button Select</SelectItem>
                  </SelectContent>
                </Select>
                {errors.display_type && (
                  <p className="text-sm text-red-500 mt-1">
                    {errors.display_type.message}
                  </p>
                )}
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={
                  createAttribute.isPending || updateAttribute.isPending
                }
              >
                {(createAttribute.isPending || updateAttribute.isPending) && (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                )}
                {editingAttr ? "Update" : "Create"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="border rounded-md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Attribute Name</TableHead>
              <TableHead>Display Type</TableHead>
              <TableHead>Values</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={`skeleton-${i}`} className="animate-pulse">
                  <TableCell><div className="h-4 w-28 bg-muted/60 rounded" /></TableCell>
                  <TableCell><div className="h-4 w-20 bg-muted/50 rounded" /></TableCell>
                  <TableCell><div className="h-5 w-48 bg-muted/60 rounded-full" /></TableCell>
                  <TableCell className="text-right">
                    <div className="h-8 w-16 bg-muted/60 rounded ml-auto" />
                  </TableCell>
                </TableRow>
              ))
            ) : isError ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-8">
                  <p className="text-sm text-destructive font-medium mb-3">
                    Failed to load attributes. Please check your network.
                  </p>
                  <Button variant="outline" size="sm" onClick={() => refetch()}>
                    <RefreshCw className="w-3.5 h-3.5 mr-2" /> Try Again
                  </Button>
                </TableCell>
              </TableRow>
            ) : (
              attributes?.map((attr: AttributeWithValues) => (
                <TableRow key={attr.id}>
                  <TableCell className="font-medium">{attr.name}</TableCell>
                  <TableCell className="capitalize">
                    {attr.display_type}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {attr.values.map((val) => (
                        <Badge key={val.id} variant="secondary" className="pr-1">
                          {val.value}
                          <button
                            onClick={() => handleDeleteValue(val.id)}
                            className="ml-1 hover:bg-destructive/20 rounded-full p-0.5 transition-colors"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </Badge>
                      ))}
                      <Dialog
                        open={valueDialogOpen && activeAttrId === attr.id}
                        onOpenChange={(open) => {
                          setValueDialogOpen(open);
                          if (open) setActiveAttrId(attr.id);
                          else {
                            setActiveAttrId(null);
                            setNewValue("");
                          }
                        }}
                      >
                        <DialogTrigger asChild>
                          <Badge
                            variant="outline"
                            className="cursor-pointer hover:bg-secondary border-dashed"
                          >
                            <Plus className="w-3 h-3 mr-1" /> Add Value
                          </Badge>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Add values to "{attr.name}"</DialogTitle>
                          </DialogHeader>
                          <div className="flex items-center space-x-2">
                            <Input
                              value={newValue}
                              onChange={(e) => setNewValue(e.target.value)}
                              placeholder="e.g. Red, XL, 15-inch"
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddValue();
                                }
                              }}
                            />
                            <Button
                              onClick={handleAddValue}
                              disabled={!newValue.trim() || createValue.isPending}
                            >
                              {createValue.isPending ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                "Add"
                              )}
                            </Button>
                          </div>
                          <div className="mt-4 flex flex-wrap gap-2">
                            {attr.values.map((val) => (
                              <Badge
                                key={val.id}
                                variant="secondary"
                                className="px-2 py-1"
                              >
                                {val.value}
                              </Badge>
                            ))}
                          </div>
                        </DialogContent>
                      </Dialog>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleEdit(attr)}
                    >
                      <Edit className="w-4 h-4 text-blue-500" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(attr.id)}
                    >
                      <Trash2 className="w-4 h-4 text-red-500" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
            {!isLoading && !isError && (!attributes || attributes.length === 0) && (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="text-center py-8 text-muted-foreground"
                >
                  No attributes found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

// Just a local icon override
const X = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);
