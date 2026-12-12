import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { extractNodeText, matchesSelectSearch } from "@/lib/select-search";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

beforeAll(() => {
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
  }
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

describe("select-search helpers", () => {
  it("extracts text from nested JSX, arrays, and primitives", () => {
    expect(extractNodeText("Cash")).toBe("Cash");
    expect(extractNodeText(["Toyota", " (", "TYT", ")"])).toBe("Toyota  ( TYT )");
    expect(
      extractNodeText(
        <span>
          <strong>Main</strong> Warehouse
        </span>,
      ),
    ).toBe("Main  Warehouse");
  });

  it("matches case-insensitively and ignores extra whitespace", () => {
    expect(matchesSelectSearch("Engine & Filters", "filter")).toBe(true);
    expect(matchesSelectSearch("Engine & Filters", "brake")).toBe(false);
    expect(matchesSelectSearch("Engine & Filters", "   ")).toBe(true);
  });
});

describe("SearchableSelect", () => {
  const options = [
    { value: "cat-1", label: "Engine Parts" },
    { value: "cat-2", label: "Brake Pads" },
    { value: "cat-3", label: "Air Filters" },
  ];

  it("filters options when typing in the search input and selects matching option", () => {
    const onValueChange = vi.fn();
    render(
      <SearchableSelect
        options={options}
        value=""
        onValueChange={onValueChange}
        placeholder="Select Category"
        searchPlaceholder="Search category..."
      />,
    );

    fireEvent.click(screen.getByRole("combobox"));
    const searchInput = screen.getByPlaceholderText("Search category...");
    fireEvent.change(searchInput, { target: { value: "brake" } });

    expect(screen.getByText("Brake Pads")).toBeTruthy();
    expect(screen.queryByText("Engine Parts")).toBeNull();

    fireEvent.click(screen.getByText("Brake Pads"));
    expect(onValueChange).toHaveBeenCalledWith("cat-2");
  });
});

describe("Radix Select with global search", () => {
  it("renders search bar inside SelectContent and filters SelectItems", () => {
    const onValueChange = vi.fn();
    render(
      <Select value="" onValueChange={onValueChange}>
        <SelectTrigger>
          <SelectValue placeholder="Pick status" />
        </SelectTrigger>
        <SelectContent searchPlaceholder="Filter status...">
          <SelectItem value="pending">Pending</SelectItem>
          <SelectItem value="shipped">Shipped</SelectItem>
          <SelectItem value="delivered">Delivered</SelectItem>
        </SelectContent>
      </Select>,
    );

    fireEvent.click(screen.getByRole("combobox"));
    const searchInput = screen.getByPlaceholderText("Filter status...");
    fireEvent.change(searchInput, { target: { value: "ship" } });

    const shippedOption = screen.getByRole("option", { name: "Shipped" });
    expect(shippedOption.hasAttribute("hidden")).toBe(false);

    const hiddenPending = screen.getByText("Pending").closest('[role="option"]');
    expect(hiddenPending?.hasAttribute("hidden")).toBe(true);

    fireEvent.click(shippedOption);
    expect(onValueChange).toHaveBeenCalledWith("shipped");
  });
});
