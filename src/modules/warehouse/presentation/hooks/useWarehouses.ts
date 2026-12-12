import { useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { WarehouseService } from "../../application/services/warehouse.service";
import { CreateWarehouseDTO, UpdateWarehouseDTO } from "../../domain/types";
import { resolveDefaultWarehouse } from "../../domain/default-warehouse";
import { useToast } from "@/hooks/use-toast";
import { getFriendlyErrorMessage } from "@/lib/error-utils";

export const useWarehouses = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const query = useQuery({
    queryKey: ["warehouses"],
    queryFn: WarehouseService.getAllWarehouses,
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateWarehouseDTO) =>
      WarehouseService.createWarehouse(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["warehouses"] });
      toast({
        title: "Success",
        description: "Warehouse created successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: getFriendlyErrorMessage(error, "Failed to create warehouse."),
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: UpdateWarehouseDTO) =>
      WarehouseService.updateWarehouse(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["warehouses"] });
      toast({
        title: "Success",
        description: "Warehouse updated successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: getFriendlyErrorMessage(error, "Failed to update warehouse."),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => WarehouseService.deleteWarehouse(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["warehouses"] });
      toast({
        title: "Success",
        description: "Warehouse deleted successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: getFriendlyErrorMessage(error, "Failed to delete warehouse."),
      });
    },
  });

  return {
    warehouses: query.data,
    isLoading: query.isLoading,
    createWarehouse: createMutation.mutateAsync,
    updateWarehouse: updateMutation.mutateAsync,
    deleteWarehouse: deleteMutation.mutateAsync,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
};

export const useDefaultWarehouse = () => {
  const { warehouses, isLoading } = useWarehouses();

  const defaultWarehouse = useMemo(
    () => resolveDefaultWarehouse(warehouses),
    [warehouses],
  );

  return {
    defaultWarehouse,
    defaultWarehouseId: defaultWarehouse?.id ?? "",
    warehouses: warehouses ?? [],
    isLoading,
  };
};
