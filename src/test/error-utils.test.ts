import { describe, it, expect } from "vitest";
import { getFriendlyErrorMessage } from "@/lib/error-utils";

describe("getFriendlyErrorMessage", () => {
  it("formats PostgreSQL foreign-key violations clearly", () => {
    expect(
      getFriendlyErrorMessage({
        code: "23503",
        message: 'update or delete on table "products" violates foreign key constraint',
        details: 'Key (id)=(123) is still referenced from table "sales_order_items".',
      }),
    ).toBe("Cannot delete because it is still used in sales order items.");

    expect(getFriendlyErrorMessage({ code: "23503", message: "" })).toContain(
      "Cannot delete because this item is still linked",
    );
  });

  it("formats unique constraint and RLS permission errors cleanly", () => {
    expect(
      getFriendlyErrorMessage({ code: "23505", message: "duplicate key" }),
    ).toBe("A record with the same name, code, or slug already exists.");

    expect(
      getFriendlyErrorMessage({ code: "42501", message: "permission denied" }),
    ).toBe("Permission denied: your account does not have permission for this action.");
  });

  it("extracts raw message or falls back when empty", () => {
    expect(
      getFriendlyErrorMessage(new Error("Network timeout"), "Fallback"),
    ).toBe("Network timeout");
    expect(getFriendlyErrorMessage(null, "Fallback message")).toBe(
      "Fallback message",
    );
  });
});
