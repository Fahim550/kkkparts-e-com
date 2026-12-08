import { useLanguage } from "@/context/LanguageContext";
import { CartItem } from "@/context/CartContext";
import { AppliedDiscountRule, getCartItemUnitPrice } from "@/lib/dealer-pricing";
import DirhamIcon from "@/components/DirhamIcon";
import StepContactInfo from "@/components/checkout/StepContactInfo";
import { Loader2 } from "lucide-react";

interface DealerDirectCheckoutProps {
  form: {
    fullName: string;
    phone: string;
    address: string;
    area: string;
    notes: string;
  };
  errors: Record<string, string>;
  onChange: (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => void;
  items: CartItem[];
  cartTotal: number;
  shippingCharge: number;
  total: number;
  discountAmount: number;
  couponDiscountAmount?: number;
  appliedDiscountRules?: AppliedDiscountRule[];
  appliedCoupon: { code: string } | null;
  isSubmitting: boolean;
  onSubmit: () => void;
  editingInfo: boolean;
}

const DealerDirectCheckout = ({
  form,
  errors,
  onChange,
  items,
  cartTotal,
  shippingCharge,
  total,
  discountAmount,
  couponDiscountAmount = discountAmount,
  appliedDiscountRules = [],
  appliedCoupon,
  isSubmitting,
  onSubmit,
  editingInfo,
}: DealerDirectCheckoutProps) => {
  const { t } = useLanguage();

  return (
    <div className="space-y-6">
      {editingInfo && (
        <div className="bg-muted/50 rounded-lg p-4">
          <p className="text-xs text-amber-600 font-body mb-3">
            Please complete any missing delivery information before placing your order.
          </p>
          <StepContactInfo form={form} errors={errors} onChange={onChange} />
        </div>
      )}

      {/* Items */}
      <div>
        <h3 className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-3">
          {items.reduce((s, i) => s + i.quantity, 0)}{" "}
          {t("checkout.items_count")}
        </h3>
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={`${item.product.id}-${item.size}-${item.color}`}
              className="flex gap-3 p-3 bg-muted/30 rounded-lg"
            >
              <div className="w-14 h-14 bg-muted rounded overflow-hidden shrink-0">
                <img
                  src={item.product.image}
                  alt={item.product.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-body text-xs font-bold truncate text-foreground">
                  {item.product.name}
                </p>
                <p className="font-body text-xs text-muted-foreground">
                  {item.size ? `${t("size")} ${item.size} · ` : ""}
                  {item.color ? `${item.color} · ` : ""}x{item.quantity}
                </p>
                <p className="font-body text-xs font-bold text-blue-500 flex items-center">
                  <DirhamIcon className="w-[2em] mr-1" />
                  {(getCartItemUnitPrice(item, true) * item.quantity).toFixed(3)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Totals */}
      <div className="border-t border-border pt-4 space-y-2 font-body text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">{t("cart.subtotal")}</span>
          <span className="flex items-center">
            <DirhamIcon className="w-[3em] mr-1" />
            {cartTotal.toFixed(3)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">{t("cart.shipping")}</span>
          <span className="flex items-center">
            {shippingCharge === 0 ? (
              t("cart.free")
            ) : (
              <>
                <DirhamIcon className="w-[3em] mr-1" />
                {shippingCharge.toFixed(3)}
              </>
            )}
          </span>
        </div>
        {appliedDiscountRules.map((rule) => (
          <div key={rule.id} className="flex justify-between text-green-600">
            <span>Special Offer ({rule.name})</span>
            <span className="flex items-center">
              -<DirhamIcon className="w-[1.2em] mx-1" />
              {rule.amount.toFixed(3)}
            </span>
          </div>
        ))}
        {appliedCoupon && (
          <div className="flex justify-between text-green-600">
            <span>Discount ({appliedCoupon.code})</span>
            <span className="flex items-center">
              -<DirhamIcon className="w-[1.2em] mx-1" />
              {couponDiscountAmount.toFixed(3)}
            </span>
          </div>
        )}
        <div className="flex justify-between font-heading text-xl font-bold border-t border-border pt-3 text-foreground">
          <span>{t("cart.total")}</span>
          <span className="text-blue-500 font-bold flex items-center">
            <DirhamIcon className="w-[3em] mr-1" />
            {total.toFixed(3)}
          </span>
        </div>
      </div>

      {/* Direct Place Order Button */}
      <div className="pt-4 border-t border-border">
        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmitting}
          className="w-full bg-primary text-primary-foreground px-8 py-3.5 font-body text-sm font-bold tracking-wider uppercase hover:bg-primary/90 transition-all rounded-md disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
          {isSubmitting ? t("checkout.placing") : t("checkout.place_order")}
        </button>
      </div>
    </div>
  );
};

export default DealerDirectCheckout;
