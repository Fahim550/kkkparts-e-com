import * as React from "react";
import { Check, ChevronsUpDown, MapPin, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
  const [open, setOpen] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);

  const hasExactMatch = React.useMemo(
    () => options.some((opt) => opt.value === value),
    [options, value],
  );

  return (
    <Popover open={open} onOpenChange={setOpen} modal={false}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between bg-background px-3 font-normal h-10"
        >
          <span
            className={cn(
              "flex items-center gap-1.5 truncate text-left",
              !value && "text-muted-foreground",
            )}
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 opacity-60" />
            <span className="truncate">{value || placeholder}</span>
          </span>
          <span className="flex items-center gap-1 shrink-0 ml-2">
            {value && (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Clear location"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange("");
                }}
                className="rounded-sm p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
            <ChevronsUpDown className="h-4 w-4 opacity-50" />
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[320px] max-w-[90vw] p-0 shadow-lg border rounded-lg z-[200] pointer-events-auto"
        align="start"
        data-radix-scroll-lock-ignore="true"
        onWheel={(e) => e.stopPropagation()}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          setTimeout(() => {
            inputRef.current?.focus();
          }, 0);
        }}
      >
        <Command className="w-full overflow-hidden">
          <CommandInput
            ref={inputRef}
            placeholder="Search zone, shelf, or bin..."
            value={searchTerm}
            onValueChange={setSearchTerm}
          />
          <CommandList
            className="max-h-60 overflow-y-auto"
            onWheel={(e) => e.stopPropagation()}
          >
            <CommandEmpty>No matching location found.</CommandEmpty>
            <CommandGroup>
              {value && !hasExactMatch && (
                <CommandItem
                  value={value}
                  onSelect={() => {
                    onChange(value);
                    setOpen(false);
                    setSearchTerm("");
                  }}
                >
                  <Check className="mr-2 h-4 w-4 opacity-100 shrink-0" />
                  <span className="truncate">{value}</span>
                </CommandItem>
              )}
              {options.map((opt) => (
                <CommandItem
                  key={opt.key}
                  value={opt.label}
                  onSelect={() => {
                    onChange(opt.value === value ? "" : opt.value);
                    setOpen(false);
                    setSearchTerm("");
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4 shrink-0",
                      value === opt.value ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="truncate">{opt.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
