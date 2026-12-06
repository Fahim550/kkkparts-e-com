import { Link, useNavigate } from "react-router-dom";
import { Heart, ShoppingCart, Zap } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { useFacebookTracking } from "@/hooks/useFacebookTracking";
import { Product } from "@/data/products";
import { motion } from "framer-motion";
import { toast } from "sonner";
import DirhamIcon from "@/components/DirhamIcon";
import { formatOMR } from "@/lib/currency";

interface ProductCardProps {
  product: Product;
}

const ProductCard = ({ product }: ProductCardProps) => {
  const { addToCart, toggleWishlist, isInWishlist } = useCart();
  const { user, profile } = useAuth();
  const { t } = useLanguage();
  const { fbTrackAddToCart } = useFacebookTracking();
  const navigate = useNavigate();
  const isDealer = !!user && profile?.role === "dealer" && profile?.is_approved;

  const wishlisted = isInWishlist(product.id);
  const stockCount = product.stock || 0;
  const isOutOfStock = stockCount <= 0;

  const activePrice =
    isDealer && product.dealerPrice != null
      ? Number(product.dealerPrice)
      : Number(product.price ?? 0);
  const activeOriginalPrice =
    isDealer && product.dealerOriginalPrice != null
      ? Number(product.dealerOriginalPrice)
      : product.originalPrice != null
        ? Number(product.originalPrice)
        : undefined;

  const discountPercentage = activeOriginalPrice
    ? Math.round(
        ((activeOriginalPrice - activePrice) / activeOriginalPrice) * 100,
      )
    : 0;

  const handleQuickAction = (goToCheckout: boolean) => {
    if (isOutOfStock) {
      toast.error(t("product.out_of_stock_error") || "Item is out of stock");
      return;
    }

    const hasMultipleOptions =
      (product.sizes?.length || 0) > 1 || (product.colors?.length || 0) > 1;
    if (hasMultipleOptions) {
      toast.info("Please select an option on the product page");
      navigate(`/product/${product.id}`);
      return;
    }

    const defaultSize = (product.sizes?.[0] ?? 0) as number;
    const defaultColor = product.colors?.[0] || "";
    const cartProduct = { ...product, price: activePrice };

    addToCart(cartProduct, defaultSize, defaultColor, 1, stockCount);
    fbTrackAddToCart({
      content_ids: [product.id],
      content_name: product.name,
      value: activePrice,
      num_items: 1,
    });

    if (goToCheckout) {
      navigate("/checkout");
    } else {
      toast.success(`${product.name} ${t("product.added_to_cart") || "added to cart"}`);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px 50px 0px" }}
      transition={{ duration: 0.4 }}
      className="group bg-white rounded-xl overflow-hidden shadow-[0_4px_15px_rgba(0,0,0,0.1)] md:hover:shadow-[0_8px_25px_rgba(0,0,0,0.15)] md:hover:-translate-y-1 transition-all duration-300 flex flex-col h-full"
    >
      <div className="relative aspect-square overflow-hidden bg-background">
        <Link to={`/product/${product.id}`} className="block w-full h-full">
          <img
            src={product.image}
            alt={product.name}
            width="400"
            height="400"
            decoding="async"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
          />
        </Link>

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label={`Toggle wishlist for ${product.name}`}
          className="absolute bottom-2 right-2 w-7 h-7 flex items-center justify-center bg-background/80 backdrop-blur-sm rounded-full transition-all hover:bg-background z-20 shadow-sm border border-border/50"
        >
          <Heart
            className={`w-4 h-4 ${wishlisted ? "fill-neon text-neon" : "text-muted-foreground hover:text-foreground"}`}
          />
        </button>
      </div>

      <div className="p-3 flex-1 flex flex-col justify-between">
        <Link to={`/product/${product.id}`} className="block">
          <h3 className="text-[15px] font-medium text-foreground truncate mb-1.5 uppercase group-hover:text-neon transition-colors">
            {product.name}
          </h3>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-[18px] text-blue-500 leading-none flex items-center gap-1">
              <DirhamIcon /> <span>{formatOMR(activePrice)}</span>
              {isDealer && product.dealerPrice != null && (
                <span className="text-neon text-[10px] uppercase tracking-wider bg-neon/10 px-1 py-0.5 rounded ml-1">
                  Dealer Price
                </span>
              )}
            </span>
            {activeOriginalPrice != null && activeOriginalPrice > 0 && (
              <>
                <span className="text-gray-400 font-medium line-through text-[14px] leading-none flex items-center gap-1">
                  <DirhamIcon /> <span>{formatOMR(activeOriginalPrice)}</span>
                </span>
                {discountPercentage > 0 && (
                  <span className="text-hot text-[12px] font-bold leading-none">
                    ({discountPercentage}% OFF)
                  </span>
                )}
              </>
            )}
          </div>

          <div className="mt-2 text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${stockCount > 10 ? "bg-green-500" : stockCount > 0 ? "bg-orange-500" : "bg-red-500"}`}
            ></span>
            {stockCount > 0 ? `In Stock: ${stockCount}` : "Out of Stock"}
          </div>
        </Link>

        <div className="mt-3 pt-2.5 border-t border-border/60 flex items-center gap-1.5">
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => handleQuickAction(true)}
            className="flex-1 h-8 sm:h-9 px-2.5 rounded-lg bg-neon hover:bg-neon-glow text-white font-body text-[11px] sm:text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-600"
          >
            <Zap className="w-3.5 h-3.5 fill-current shrink-0" />
            <span className="truncate">
              {isOutOfStock ? "Out of Stock" : t("product.buy_now") || "Buy Now"}
            </span>
          </button>

          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => handleQuickAction(false)}
            aria-label={`Add ${product.name} to cart`}
            title="Add to Cart"
            className="w-8 sm:w-9 h-8 sm:h-9 shrink-0 rounded-lg border border-border bg-secondary/40 hover:bg-neon/10 hover:border-neon/50 text-foreground hover:text-neon flex items-center justify-center transition-all active:scale-[0.96] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};

export default ProductCard;
