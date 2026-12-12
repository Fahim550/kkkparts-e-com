import { supabase } from "@/integrations/supabase/client";
import {
  WarehouseBin,
  CreateWarehouseBinDTO,
  UpdateWarehouseBinDTO,
} from "../../domain/types";

export class WarehouseBinRepository {
  static async getByZoneId(zoneId: string): Promise<WarehouseBin[]> {
    const { data, error } = await supabase
      .from("warehouse_bins")
      .select("*")
      .eq("zone_id", zoneId)
      .order("code");

    if (error) throw error;
    return data || [];
  }

  static async getById(id: string): Promise<WarehouseBin | null> {
    const { data, error } = await supabase
      .from("warehouse_bins")
      .select("*")
      .eq("id", id)
      .single();

    if (error) throw error;
    return data;
  }

  static async create(payload: CreateWarehouseBinDTO): Promise<WarehouseBin> {
    const normalizedPayload: CreateWarehouseBinDTO = {
      ...payload,
      barcode: payload.barcode?.trim() ? payload.barcode.trim() : null,
    };
    const { data, error } = await supabase
      .from("warehouse_bins")
      .insert(normalizedPayload)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async update(payload: UpdateWarehouseBinDTO): Promise<WarehouseBin> {
    const { id, ...updateData } = payload;
    const normalizedUpdate = {
      ...updateData,
      ...(updateData.barcode !== undefined
        ? { barcode: updateData.barcode?.trim() ? updateData.barcode.trim() : null }
        : {}),
    };
    const { data, error } = await supabase
      .from("warehouse_bins")
      .update(normalizedUpdate)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async delete(id: string): Promise<void> {
    const { error } = await supabase
      .from("warehouse_bins")
      .delete()
      .eq("id", id);

    if (error) throw error;
  }
}
