import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
// Shared enriched product shape used in the cart (compatible with DealerDashboard)
export interface CartProduct {
  id: string;
  name: string;
  brand: string;
  price: number;
  originalPrice?: number;
  dealerPrice?: number;
  dealerOriginalPrice?: number;
  category: string;
  image: string;
  images?: string[];
  sizes?: number[];
  colors?: string[];
  description?: string;
  rating?: number;
  reviews?: number;
  stock?: number;
  isTrending?: boolean;
  isNew?: boolean;
  isOffer?: boolean;
  createdAt?: string;
  itemCode?: string;
}
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import {
  AppliedDiscountRule,
  DiscountRuleLike,
  evaluateCartDiscountRules,
  getCartItemUnitPrice,
} from "@/lib/dealer-pricing";
import { toast } from "sonner";

export interface CartItem {
  product: CartProduct;
  quantity: number;
  size: number;
  color: string;
  stock?: number;
}

export interface AppliedCoupon {
  code: string;
  type: string;
  value: number;
}

interface CartContextType {
  items: CartItem[];
  wishlist: string[];
  addToCart: (
    product: CartProduct,
    size: number,
    color: string,
    quantity?: number,
    stock?: number,
  ) => void;
  removeFromCart: (productId: string, size?: number, color?: string) => void;
  updateQuantity: (
    productId: string,
    quantity: number,
    size?: number,
    color?: string,
  ) => void;
  clearCart: () => void;
  toggleWishlist: (productId: string) => void;
  isInWishlist: (productId: string) => boolean;
  cartTotal: number;
  cartCount: number;
  appliedCoupon: AppliedCoupon | null;
  discountAmount: number;
  couponDiscountAmount: number;
  autoDiscountAmount: number;
  appliedDiscountRules: AppliedDiscountRule[];
  applyCoupon: (coupon: AppliedCoupon) => void;
  removeCoupon: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const getOwnerKey = (userId?: string | null) =>
  userId ? `user_${userId}` : "guest";

const getStorageKeys = (ownerKey: string) => ({
  cart: `cart_${ownerKey}`,
  wishlist: `wishlist_${ownerKey}`,
  coupon: `appliedCoupon_${ownerKey}`,
});

interface CartStorageState {
  owner: string;
  items: CartItem[];
  wishlist: string[];
  appliedCoupon: AppliedCoupon | null;
}

const safeParse = <T,>(raw: string | null, fallback: T): T => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const loadOwnerState = (ownerKey: string): CartStorageState => {
  const keys = getStorageKeys(ownerKey);
  return {
    owner: ownerKey,
    items: safeParse<CartItem[]>(localStorage.getItem(keys.cart), []),
    wishlist: safeParse<string[]>(localStorage.getItem(keys.wishlist), []),
    appliedCoupon: safeParse<AppliedCoupon | null>(
      localStorage.getItem(keys.coupon),
      null,
    ),
  };
};

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, profile } = useAuth();
  const isDealer = !!user && profile?.role === "dealer" && profile?.is_approved;
  const ownerKey = getOwnerKey(user?.id);

  const [state, setState] = useState<CartStorageState>(() =>
    loadOwnerState(ownerKey),
  );
  const [discountRules, setDiscountRules] = useState<DiscountRuleLike[]>([]);

  useEffect(() => {
    setState(loadOwnerState(ownerKey));
  }, [ownerKey]);

  useEffect(() => {
    let active = true;
    const loadDiscountRules = async () => {
      try {
        if (typeof supabase?.from !== "function") return;
        const { data, error } = await supabase
          .from("discount_rules")
          .select("*, discount_rule_conditions(*)")
          .eq("is_active", true)
          .order("priority", { ascending: false });
        if (!error && Array.isArray(data) && active) {
          setDiscountRules(data as DiscountRuleLike[]);
        }
      } catch {
        // Ignore if discount rules cannot be fetched in offline/test environments
      }
    };
    loadDiscountRules();
    return () => {
      active = false;
    };
  }, [user?.id, isDealer]);

  useEffect(() => {
    if (state.owner !== ownerKey) return;
    const keys = getStorageKeys(ownerKey);
    localStorage.setItem(keys.cart, JSON.stringify(state.items));
    localStorage.setItem(keys.wishlist, JSON.stringify(state.wishlist));
    if (state.appliedCoupon) {
      localStorage.setItem(keys.coupon, JSON.stringify(state.appliedCoupon));
    } else {
      localStorage.removeItem(keys.coupon);
    }
  }, [state, ownerKey]);

  const { items, wishlist, appliedCoupon } = state;

  const addToCart = useCallback(
    (
      product: CartProduct,
      size: number,
      color: string,
      quantity: number = 1,
      stock?: number,
    ) => {
      setState((prevState) => {
        const prev = prevState.items;
        const existing = prev.find(
          (i) =>
            i.product.id === product.id && i.size === size && i.color === color,
        );
        if (existing) {
          const newQty = existing.quantity + quantity;
          if (stock !== undefined && newQty > stock) {
            toast.error(`Only ${stock} items available`);
            return {
              ...prevState,
              items: prev.map((i) =>
                i === existing ? { ...i, quantity: stock, stock } : i,
              ),
            };
          }
          return {
            ...prevState,
            items: prev.map((i) =>
              i === existing
                ? {
                    ...i,
                    quantity: newQty,
                    stock: stock !== undefined ? stock : i.stock,
                  }
                : i,
            ),
          };
        }
        if (stock !== undefined && stock <= 0) {
          toast.error("Item is out of stock");
          return prevState;
        }
        const initialQty =
          stock !== undefined && quantity > stock ? stock : quantity;
        if (stock !== undefined && quantity > stock) {
          toast.error(`Only ${stock} items available`);
        }
        return {
          ...prevState,
          items: [
            ...prev,
            { product, quantity: initialQty, size, color, stock },
          ],
        };
      });
    },
    [],
  );

  const removeFromCart = useCallback(
    (productId: string, size?: number, color?: string) => {
      setState((prevState) => ({
        ...prevState,
        items: prevState.items.filter((i) => {
          if (size !== undefined && color !== undefined) {
            return !(
              i.product.id === productId &&
              i.size === size &&
              i.color === color
            );
          }
          return i.product.id !== productId;
        }),
      }));
    },
    [],
  );

  const updateQuantity = useCallback(
    (productId: string, quantity: number, size?: number, color?: string) => {
      if (quantity <= 0) {
        removeFromCart(productId, size, color);
        return;
      }
      setState((prevState) => ({
        ...prevState,
        items: prevState.items.map((i) => {
          if (
            i.product.id === productId &&
            (size === undefined || i.size === size) &&
            (color === undefined || i.color === color)
          ) {
            if (i.stock !== undefined && quantity > i.stock) {
              toast.error(`Only ${i.stock} items available`);
              return { ...i, quantity: i.stock };
            }
            return { ...i, quantity };
          }
          return i;
        }),
      }));
    },
    [removeFromCart],
  );

  const clearCart = useCallback(
    () => setState((prevState) => ({ ...prevState, items: [] })),
    [],
  );

  const toggleWishlist = useCallback((productId: string) => {
    setState((prevState) => ({
      ...prevState,
      wishlist: prevState.wishlist.includes(productId)
        ? prevState.wishlist.filter((id) => id !== productId)
        : [...prevState.wishlist, productId],
    }));
  }, []);

  const isInWishlist = useCallback(
    (productId: string) => wishlist.includes(productId),
    [wishlist],
  );

  const cartTotal = items.reduce(
    (sum, i) => sum + getCartItemUnitPrice(i, isDealer) * i.quantity,
    0,
  );

  const cartCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const applyCoupon = useCallback((coupon: AppliedCoupon) => {
    setState((prevState) => ({ ...prevState, appliedCoupon: coupon }));
  }, []);

  const removeCoupon = useCallback(() => {
    setState((prevState) => ({ ...prevState, appliedCoupon: null }));
  }, []);

  const { autoDiscountAmount, appliedRules: appliedDiscountRules } =
    evaluateCartDiscountRules({
      rules: discountRules,
      items,
      isDealer,
      userId: user?.id,
    });

  let couponDiscountAmount = 0;
  if (appliedCoupon) {
    if (appliedCoupon.type === "percentage") {
      couponDiscountAmount = cartTotal * (appliedCoupon.value / 100);
    } else if (appliedCoupon.type === "fixed") {
      couponDiscountAmount = appliedCoupon.value;
    }
  }
  couponDiscountAmount = Math.min(couponDiscountAmount, cartTotal);

  // Ensure total discount doesn't exceed cart total
  const discountAmount = Math.min(
    cartTotal,
    couponDiscountAmount + autoDiscountAmount,
  );

  return (
    <CartContext.Provider
      value={{
        items,
        wishlist,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        toggleWishlist,
        isInWishlist,
        cartTotal,
        cartCount,
        appliedCoupon,
        discountAmount,
        couponDiscountAmount,
        autoDiscountAmount,
        appliedDiscountRules,
        applyCoupon,
        removeCoupon,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within a CartProvider");
  return context;
};
