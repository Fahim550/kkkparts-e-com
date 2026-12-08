import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CheckoutPage from "@/pages/CheckoutPage";

const mockMutateAsync = vi.fn();
const mockClearCart = vi.fn();
const mockAuthState = {
  user: null as any,
  profile: null as any,
  loading: false,
};

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/context/CartContext", () => ({
  useCart: () => ({
    items: [
      {
        product: {
          id: "prod-1",
          name: "Brake Pads",
          brand: "Toyota",
          price: 25,
          dealerPrice: 20,
          category: "Brakes",
          image: "/placeholder.svg",
        },
        quantity: 2,
        size: 0,
        color: "Standard",
      },
    ],
    cartTotal: 40,
    clearCart: mockClearCart,
    appliedCoupon: null,
    discountAmount: 4,
    couponDiscountAmount: 0,
    autoDiscountAmount: 4,
    appliedDiscountRules: [
      { id: "rule-1", name: "Dealer Special 10%", amount: 4 },
    ],
  }),
}));

vi.mock("@/context/LanguageContext", () => ({
  useLanguage: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        "checkout.title": "Checkout",
        "checkout.back_to_cart": "Back to Cart",
        "checkout.secure_checkout": "Secure Checkout",
        "checkout.contact_info": "Contact Information",
        "checkout.shipping_method": "Shipping Method",
        "checkout.payment_method": "Payment Method",
        "checkout.cod": "Cash on Delivery (COD)",
        "checkout.place_order": "Place Order",
        "checkout.placing": "Placing Order...",
        "checkout.next": "Continue",
        "checkout.back": "Back",
        "checkout.step_info": "Your Info",
        "checkout.step_shipping": "Shipping",
        "checkout.step_review": "Review",
        "checkout.items_count": "items",
        "checkout.edit": "Edit",
        "checkout.notes": "Notes",
        "checkout.delivery_instructions": "Delivery instructions...",
        "checkout.order_success": "Order placed successfully!",
        "checkout.order_confirmed": "Order Confirmed!",
        "checkout.order_placed": "has been placed",
        "checkout.payment_cod": "Payment: Cash on Delivery",
        "checkout.continue_shopping": "Continue Shopping",
        "checkout.go_home": "Go Home",
        "cart.subtotal": "Subtotal",
        "cart.shipping": "Shipping",
        "cart.free": "Free",
        "cart.total": "Total",
        size: "Size",
      };
      return map[key] || key;
    },
    lang: "en",
  }),
}));

vi.mock("@/hooks/useDatabase", () => ({
  useAddOrder: () => ({
    mutateAsync: mockMutateAsync,
  }),
}));

vi.mock("@/hooks/useCheckoutLeads", () => ({
  useCheckoutLeadAutoSave: () => ({
    save: vi.fn(),
    markCompleted: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock("@/hooks/useFacebookTracking", () => ({
  useFacebookTracking: () => ({
    fbTrackInitiateCheckout: vi.fn(),
    fbTrackPurchase: vi.fn(),
  }),
}));

vi.mock("@/hooks/useShippingMethods", () => ({
  useShippingMethods: () => ({
    data: [
      {
        id: "ship-1",
        name: "Standard Delivery",
        charge: 0,
        area_zone: "Muscat",
        estimated_delivery: "1-2 days",
      },
    ],
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: { stock: 10 } }),
        }),
      }),
      update: () => ({
        eq: async () => ({ error: null }),
      }),
    }),
  },
}));

vi.mock("@/components/Navbar", () => ({
  default: () => <nav data-testid="navbar" />,
}));

vi.mock("@/components/Footer", () => ({
  default: () => <footer data-testid="footer" />,
}));

describe("CheckoutPage approved dealer flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMutateAsync.mockResolvedValue({ id: "order-1" });
    mockAuthState.user = null;
    mockAuthState.profile = null;
    mockAuthState.loading = false;
  });

  it("shows only order items/totals and Place Order button for an approved dealer", async () => {
    mockAuthState.user = {
      id: "dealer-1",
      email: "dealer@example.com",
      user_metadata: {},
    };
    mockAuthState.profile = {
      id: "dealer-1",
      role: "dealer",
      is_approved: true,
      full_name: "Al Maha Auto Parts LLC",
      phone: "99112233",
      area: "Ruwi",
      sponsored_details: "Building 12, Industrial Area",
    };

    render(
      <MemoryRouter>
        <CheckoutPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Brake Pads")).toBeInTheDocument();
    expect(screen.getByText("Special Offer (Dealer Special 10%)")).toBeInTheDocument();
    expect(screen.queryByText("Approved Dealer Express Order")).not.toBeInTheDocument();
    expect(screen.queryByText("Contact Information")).not.toBeInTheDocument();
    expect(screen.queryByText("Notes")).not.toBeInTheDocument();
    expect(screen.queryByText(/Shipping Method/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Your Info")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /continue/i })).not.toBeInTheDocument();

    const placeOrderBtn = screen.getByRole("button", { name: /place order/i });
    fireEvent.click(placeOrderBtn);

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          customer_name: "Al Maha Auto Parts LLC",
          customer_email: "dealer@example.com",
          customer_phone: "99112233",
          shipping_address: "Ruwi, Building 12, Industrial Area, Oman",
          total: 36,
          items: [
            expect.objectContaining({
              productId: "prod-1",
              quantity: 2,
              price: 20,
            }),
          ],
        }),
      );
    });
  });

  it("keeps step-by-step checkout for non-dealer customers", () => {
    render(
      <MemoryRouter>
        <CheckoutPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Your Info")).toBeInTheDocument();
    expect(screen.getByText("Shipping")).toBeInTheDocument();
    expect(screen.getByText("Review")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /continue/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /place order/i })).not.toBeInTheDocument();
  });

  it("keeps step-by-step checkout for unapproved dealers", () => {
    mockAuthState.user = {
      id: "dealer-2",
      email: "pending@example.com",
      user_metadata: {},
    };
    mockAuthState.profile = {
      id: "dealer-2",
      role: "dealer",
      is_approved: false,
      full_name: "Pending Dealer",
      phone: "99887766",
      area: "Seeb",
      sponsored_details: "Street 5",
    };

    render(
      <MemoryRouter>
        <CheckoutPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Your Info")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /continue/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /place order/i })).not.toBeInTheDocument();
  });
});
