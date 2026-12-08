import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { ProductService } from "../../application/services/product.service";
import {
  CreateProductDTO,
  UpdateProductDTO,
  CreateProductVariationDTO,
  UpdateProductVariationDTO,
} from "../../domain/types";

export const PRODUCT_KEYS = {
  templates: ["products", "templates"] as const,
  templateDetail: (id: string) => ["products", "templates", id] as const,
  stockSummary: ["stock-balances", "product-summary"] as const,
};

function invalidateProductCatalogQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  templateId?: string,
) {
  queryClient.invalidateQueries({ queryKey: PRODUCT_KEYS.templates });
  queryClient.invalidateQueries({ queryKey: ["products"] });
  queryClient.invalidateQueries({ queryKey: ["products", "active"] });
  queryClient.invalidateQueries({ queryKey: ["pos-price-list-items"] });
  queryClient.invalidateQueries({ queryKey: ["pos-warehouse-stock"] });
  queryClient.invalidateQueries({ queryKey: ["stock-balances"] });
  if (templateId) {
    queryClient.invalidateQueries({
      queryKey: PRODUCT_KEYS.templateDetail(templateId),
    });
  }
}

export function useProductTemplates() {
  return useQuery({
    queryKey: PRODUCT_KEYS.templates,
    queryFn: () => ProductService.getAllProductTemplates(),
    staleTime: 1000 * 60 * 5,
    placeholderData: keepPreviousData,
  });
}

export function useProductStockBalances() {
  return useQuery({
    queryKey: PRODUCT_KEYS.stockSummary,
    queryFn: () => ProductService.getAllStockBalances(),
    staleTime: 1000 * 30,
    placeholderData: keepPreviousData,
  });
}

export function useProductTemplate(id: string) {
  return useQuery({
    queryKey: PRODUCT_KEYS.templateDetail(id),
    queryFn: () => ProductService.getProductTemplateById(id),
    enabled: !!id,
  });
}

export function useCreateProductTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateProductDTO) =>
      ProductService.createProductTemplate(data),
    onSuccess: () => {
      invalidateProductCatalogQueries(queryClient);
    },
  });
}

export function useUpdateProductTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateProductDTO) =>
      ProductService.updateProductTemplate(data),
    onSuccess: (_, variables) => {
      invalidateProductCatalogQueries(queryClient, variables.id);
    },
  });
}

export function useSetProductActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      ProductService.setProductActive(id, isActive),
    onSuccess: (_, variables) => {
      invalidateProductCatalogQueries(queryClient, variables.id);
    },
  });
}

export function useDeleteProductTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => ProductService.deleteProductTemplate(id),
    onSuccess: () => {
      invalidateProductCatalogQueries(queryClient);
    },
  });
}

// --- Variations ---

export function useCreateProductVariation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateProductVariationDTO) =>
      ProductService.createProductVariation(data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: PRODUCT_KEYS.templates });
      queryClient.invalidateQueries({
        queryKey: PRODUCT_KEYS.templateDetail(variables.product_id),
      });
    },
  });
}

export function useUpdateProductVariation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateProductVariationDTO) =>
      ProductService.updateProductVariation(data),
    onSuccess: () => {
      // In a real scenario we'd pass the product_id to precisely invalidate the detail view.
      // For now we invalidate all templates to refresh variations
      queryClient.invalidateQueries({ queryKey: PRODUCT_KEYS.templates });
    },
  });
}

export function useDeleteProductVariation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => ProductService.deleteProductVariation(id),
    onSuccess: () => {
      invalidateProductCatalogQueries(queryClient);
    },
  });
}
