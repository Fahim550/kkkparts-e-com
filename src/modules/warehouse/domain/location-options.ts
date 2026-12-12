import { WarehouseZoneWithBins } from "./types";

export interface WarehouseLocationOption {
  key: string;
  label: string;
  value: string;
  zoneId: string;
  zoneName: string;
  binId: string | null;
}

/**
 * Builds selectable storage location options from warehouse zones & bins.
 * Lists each bin under its zone, and falls back to the zone itself when a zone has no bins yet.
 */
export function buildWarehouseLocationOptions(
  zones: WarehouseZoneWithBins[] | undefined | null,
): WarehouseLocationOption[] {
  if (!zones || zones.length === 0) return [];

  const options: WarehouseLocationOption[] = [];

  for (const zone of zones) {
    const bins = zone.bins || [];
    if (bins.length > 0) {
      for (const bin of bins) {
        const label = `${zone.name} / ${bin.name} (${bin.code})`;
        options.push({
          key: `bin:${bin.id}`,
          label,
          value: label,
          zoneId: zone.id,
          zoneName: zone.name,
          binId: bin.id,
        });
      }
    } else {
      const label = `${zone.name} (${zone.code})`;
      options.push({
        key: `zone:${zone.id}`,
        label,
        value: label,
        zoneId: zone.id,
        zoneName: zone.name,
        binId: null,
      });
    }
  }

  return options;
}

export function findBinIdForLocationValue(
  options: WarehouseLocationOption[],
  locationValue: string | null | undefined,
): string | null {
  if (!locationValue) return null;
  const normalized = locationValue.trim().toLowerCase();
  const match = options.find(
    (opt) => opt.value.trim().toLowerCase() === normalized,
  );
  return match?.binId ?? null;
}
