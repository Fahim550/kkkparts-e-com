import { useLanguage } from "@/context/LanguageContext";
import { CartItem } from "@/context/CartContext";
import { ShippingMethod } from "@/hooks/useShippingMethods";
import DirhamIcon from "@/components/DirhamIcon";
import StepContactInfo from "@/components/checkout/StepContactInfo";
import {
  Check,
  Loader2,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  ShieldCheck,
  Truck,
  User,
} from "lucide-react";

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
  shippingMethods: ShippingMethod[];
  selectedShippingId: string;
  onSelectShipping: (id: string) => void;
  shippingCharge: number;
  total: number;
  discountAmount: number;
  appliedCoupon: { code: string } | null;
  isSubmitting: boolean;
  onSubmit: () => void;
  editingInfo: boolean;
  onToggleEditInfo: () => void;
}

const DealerDirectCheckout = ({
  form,
  errors,
  onChange,
  items,
  cartTotal,
  shippingMethods,
  selectedShippingId,
  onSelectShipping,
  shippingCharge,
  total,
  discountAmount,
  appliedCoupon,
  isSubmitting,
  onSubmit,
  editingInfo,
  onToggleEditInfo,
}: DealerDirectCheckoutProps) => {
  const { t } = useLanguage();

  const hasMissingRequiredInfo =
    !form.fullName.trim() ||
    form.phone.replace(/\D/g, "").length < 8 ||
    !form.area.trim() ||
    !form.address.trim();

  const showEditForm = editingInfo || hasMissingRequiredInfo;
  const selectedShipping = shippingMethods.find(
    (m) => m.id === selectedShippingId,
  );

  return (
    <div className="space-y-6">
      {/* Approved Dealer Banner */}
      <div className="flex items-center justify-between gap-3 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-4 py-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
          <div>
            <p className="font-body text-xs font-bold uppercase tracking-wider text-emerald-700">
              Approved Dealer Express Order
            </p>
            <p className="font-body text-xs text-muted-foreground">
              Using your registered dealer details for direct order placement.
            </p>
          </div>
        </div>
      </div>

      {/* Dealer Delivery Information */}
      <div className="bg-muted/50 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-body text-xs uppercase tracking-wider text-muted-foreground">
            {t("checkout.contact_info")}
          </h3>
          {!hasMissingRequiredInfo && (
            <button
              type="button"
              onClick={onToggleEditInfo}
              className="text-primary text-xs font-body flex items-center gap-1 hover:underline"
            >
              {editingInfo ? (
                <>
                  <Check className="w-3 h-3" /> Done
                </>
              ) : (
                <>
                  <Pencil className="w-3 h-3" /> {t("checkout.edit")}
                </>
              )}
            </button>
          )}
        </div>

        {showEditForm ? (
          <div className="pt-1">
            {hasMissingRequiredInfo && (
              <p className="text-xs text-amber-600 font-body mb-3">
                Please complete any missing delivery information below before placing your order.
              </p>
            )}
            <StepContactInfo form={form} errors={errors} onChange={onChange} />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5 font-body text-sm text-foreground">
              <p className="font-bold flex items-center gap-2">
                <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                {form.fullName}
              </p>
              <p className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                {form.phone}
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span>
                  {form.area}, {form.address}
                </span>
              </p>
            </div>

            <div className="pt-2 border-t border-border/60">
              <label className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" /> {t("checkout.notes")}
              </label>
              <textarea
                name="notes"
                value={form.notes}
                onChange={onChange}
                placeholder={t("checkout.delivery_instructions")}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-[64px] font-body"
              />
            </div>
          </div>
        )}
      </div>

      {/* Shipping & Payment */}
      <div className="bg-muted/50 rounded-lg p-4 space-y-3">
        <h3 className="font-body text-xs uppercase tracking-wider text-muted-foreground">
          {t("checkout.shipping_method")} &amp; {t("checkout.payment_method")}
        </h3>

        {shippingMethods.length > 1 ? (
          <div className="space-y-2">
            {shippingMethods.map((method) => {
              const isSelected = selectedShippingId === method.id;
              const charge = Number(method.charge);
              return (
                <label
                  key={method.id}
                  className={`flex items-center justify-between gap-3 p-3 border rounded-lg cursor-pointer transition-all bg-background ${
                    isSelected
                      ? "border-primary ring-1 ring-primary/30"
                      : "border-border hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="dealerShipping"
                      value={method.id}
                      checked={isSelected}
                      onChange={() => onSelectShipping(method.id)}
                      className="accent-primary"
                    />
                    <div>
                      <p className="font-body text-sm font-semibold text-foreground">
                        {method.name}
                      </p>
                      {method.estimated_delivery && (
                        <p className="font-body text-xs text-muted-foreground flex items-center gap-1">
                          <Truck className="w-3 h-3" />
                          {method.estimated_delivery}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="font-body text-sm font-bold text-primary flex items-center">
                    {charge === 0 ? (
                      t("cart.free")
                    ) : (
                      <>
                        <DirhamIcon className="w-[1.2em] mr-1" />
                        {charge.toFixed(3)}
                      </>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center justify-between font-body text-sm">
            <span className="text-foreground">
              {selectedShipping?.name || t("checkout.shipping_method")}
            </span>
            <span className="font-bold text-primary flex items-center">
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
        )}

        <p className="font-body text-xs text-muted-foreground pt-1 border-t border-border/60">
          {t("checkout.payment_method")}: <span className="font-semibold text-foreground">{t("checkout.cod")}</span>
        </p>
      </div>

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
                  {(item.product.price * item.quantity).toFixed(3)}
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
        {appliedCoupon && (
          <div className="flex justify-between text-green-600">
            <span>Discount ({appliedCoupon.code})</span>
            <span className="flex items-center">
              -<DirhamIcon className="w-[1.2em] mx-1" />
              {discountAmount.toFixed(3)}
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
