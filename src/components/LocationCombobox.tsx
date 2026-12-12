import * as React from "react";
import { MapPin } from "lucide-react";
import { SearchableSelect, SearchableSelectOption } from "@/components/ui/searchable-select";
import { WarehouseLocationOption } from "@/modules/warehouse/domain/location-options";

interface LocationComboboxProps {
  options: WarehouseLocationOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function LocationCombobox({
  options,
  value,
  onChange,
  placeholder = "Search or select location...",
}: LocationComboboxProps) {
  const selectOptions = React.useMemo<SearchableSelectOption[]>(() => {
    const mapped = options.map((opt) => ({
      value: opt.value,
      label: opt.label,
      searchText: opt.zoneName,
    }));
    if (value && !mapped.some((opt) => opt.value === value)) {
      mapped.unshift({ value, label: value });
    }
    return mapped;
  }, [options, value]);

  return (
    <SearchableSelect
      options={selectOptions}
      value={value}
      onValueChange={(next) => onChange(next === value ? "" : next)}
      placeholder={placeholder}
      searchPlaceholder="Search zone, shelf, or bin..."
      emptyText="No matching location found."
      allowClear
      clearValue=""
      contentClassName="w-[320px]"
      prefixIcon={<MapPin className="h-3.5 w-3.5 shrink-0 opacity-60" />}
    />
  );
}
