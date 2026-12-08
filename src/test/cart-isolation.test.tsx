import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { CartProvider, useCart } from "@/context/CartContext";

const mockAuthState = {
  user: null as any,
  profile: null as any,
  loading: false,
};

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

function CartTester() {
  const { items, addToCart } = useCart();
  return (
    <div>
      <span data-testid="count">{items.length}</span>
      <span data-testid="items">{items.map((i) => i.product.name).join(",")}</span>
      <button
        onClick={() =>
          addToCart(
            {
              id: "p1",
              name: "Oil Filter",
              brand: "Toyota",
              price: 10,
              category: "Filters",
              image: "/placeholder.svg",
            },
            0,
            "Standard",
            1,
            10,
          )
        }
      >
        Add Oil Filter
      </button>
    </div>
  );
}

describe("CartContext per-dealer isolation", () => {
  beforeEach(() => {
    localStorage.clear();
    mockAuthState.user = null;
    mockAuthState.profile = null;
  });

  it("isolates cart items per dealer user id", () => {
    mockAuthState.user = { id: "dealer-a" };
    mockAuthState.profile = { id: "dealer-a", role: "dealer", is_approved: true };

    const { rerender } = render(
      <CartProvider>
        <CartTester />
      </CartProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add Oil Filter" }));
    expect(screen.getByTestId("count")).toHaveTextContent("1");
    expect(screen.getByTestId("items")).toHaveTextContent("Oil Filter");

    // Switch to Dealer B
    mockAuthState.user = { id: "dealer-b" };
    mockAuthState.profile = { id: "dealer-b", role: "dealer", is_approved: true };
    rerender(
      <CartProvider>
        <CartTester />
      </CartProvider>,
    );

    expect(screen.getByTestId("count")).toHaveTextContent("0");
    expect(screen.getByTestId("items")).toHaveTextContent("");

    // Switch back to Dealer A — Dealer A's cart is preserved
    mockAuthState.user = { id: "dealer-a" };
    mockAuthState.profile = { id: "dealer-a", role: "dealer", is_approved: true };
    rerender(
      <CartProvider>
        <CartTester />
      </CartProvider>,
    );

    expect(screen.getByTestId("count")).toHaveTextContent("1");
    expect(screen.getByTestId("items")).toHaveTextContent("Oil Filter");
  });
});
