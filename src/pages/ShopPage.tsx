import { useState, useMemo, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, SlidersHorizontal, Loader2 } from "lucide-react";
import { useActiveProducts } from "@/hooks/useDatabase";
import { useActiveCategories } from "@/hooks/useCategories";
import { getProductCreatedAtMs } from "@/lib/product-filters";
import { resolveProductImages } from "@/lib/product-images";
import { useLanguage } from "@/context/LanguageContext";
import { SearchableSelect } from "@/components/ui/searchable-select";
import ProductCard from "@/components/ProductCard";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const ShopPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: dbProducts = [], isLoading } = useActiveProducts();
  const { data: dbCategories = [] } = useActiveCategories();
  const { t } = useLanguage();
  const categoryFilter = searchParams.get("category") || "";
  const searchParam = searchParams.get("search") || "";
  const filterParam = searchParams.get("filter") || "";
  const [search, setSearch] = useState(searchParam);

  useEffect(() => {
    if (searchParam) setSearch(searchParam);
  }, [searchParam]);

  const [priceRange, setPriceRange] = useState<[number, number]>([0, 0]);
  const [showFilters, setShowFilters] = useState(false);
  const [filterType, setFilterType] = useState<string>(filterParam || "all");
  const [sortBy, setSortBy] = useState<string>("newest");

  useEffect(() => {
    if (filterParam === "new" || filterParam === "featured" || filterParam === "all") {
      setFilterType(filterParam);
    } else if (!filterParam) {
      setFilterType("all");
    }
  }, [filterParam]);

  const products = useMemo(() => {
    return (
      dbProducts.map((p: any) => {
        const { image: imageUrl, images } = resolveProductImages(p, "/placeholder.svg");
        const skus = Array.isArray(p.product_variations)
          ? p.product_variations.map((v: any) => `${v.sku || ""} ${v.barcode || ""}`).join(" ")
          : "";
        return {
          id: p.id,
          name: p.name,
          brand: p.brand || p.brands?.name || "",
          itemCode: p.item_code || "",
          skus,
          price: Number(p.price) || 0,
          originalPrice: p.original_price ? Number(p.original_price) : undefined,
          dealerPrice: p.dealer_price ? Number(p.dealer_price) : undefined,
          dealerOriginalPrice: p.dealer_original_price
            ? Number(p.dealer_original_price)
            : undefined,
          category: (p.category?.slug || p.categories?.slug || p.category) as any,
          image: imageUrl,
          images,
          stock: p.stock || 0,
          sizes: p.sizes || [],
          colors: p.colors || [],
          description: p.description || "",
          rating: Number(p.rating) || 4.5,
          reviews: p.reviews || 0,
          isTrending: p.is_trending || false,
          isNew: p.is_new || false,
          isOffer: (p as any).is_offer || false,
          createdAt: p.created_at || "",
        };
      }) || []
    );
  }, [dbProducts]);

  const filtered = useMemo(() => {
    const result = products.filter((p) => {
      if (categoryFilter && p.category !== categoryFilter) return false;
      
      if (filterType === 'new' && !p.isNew) return false;
      if (filterType === 'featured' && !p.isTrending) return false;

      if (search) {
        const searchTerms = search.toLowerCase().split(/\s+/).filter(Boolean);
        const searchable = `${p.name} ${p.brand} ${p.itemCode} ${p.skus} ${p.description}`.toLowerCase();
        const matchesAll = searchTerms.every((term) =>
          searchable.includes(term),
        );
        if (!matchesAll) return false;
      }
      const maxPrice = priceRange[1] > 0 ? priceRange[1] : Infinity;
      if (p.price < priceRange[0] || p.price > maxPrice) return false;
      return true;
    });

    return [...result].sort((a, b) => {
      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'price_desc') return b.price - a.price;
      return getProductCreatedAtMs(b) - getProductCreatedAtMs(a);
    });
  }, [products, categoryFilter, search, priceRange, filterType, sortBy]);

  const setCategory = (cat: string) => {
    const next = new URLSearchParams(searchParams);
    if (cat) next.set("category", cat);
    else {
      next.delete("category");
      next.delete("filter");
    }
    setSearchParams(next);
    setShowFilters(false);
  };

  const [visibleCount, setVisibleCount] = useState(12);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  // Reset visible count when filters change
  useEffect(() => {
    setVisibleCount(12);
  }, [categoryFilter, search, priceRange]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && visibleCount < filtered.length) {
          setVisibleCount((prev) => prev + 12);
        }
      },
      { threshold: 0.1 },
    );

    if (loadMoreRef.current) {
      observer.observe(loadMoreRef.current);
    }

    return () => observer.disconnect();
  }, [visibleCount, filtered.length]);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="pt-24 lg:pt-28">
        <div className="container mx-auto px-4 lg:px-8 py-4 md:py-8">

          <div className="flex flex-col md:flex-row gap-4 md:gap-8">
            <aside
              className={`${showFilters ? "block" : "hidden"} md:block w-full md:w-72 shrink-0 md:sticky md:top-28 self-start`}
            >
              <div className="bg-white border border-gray-100 p-4 md:p-6 rounded-[1rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-col gap-6 md:gap-8 md:h-[calc(100vh-8rem)] overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                <div>
                  <h3 className="font-heading font-extrabold uppercase tracking-widest text-[13px] mb-5 text-gray-900 border-b border-gray-100 pb-3">
                    {t("shop.categories")}
                  </h3>
                  <div className="space-y-1.5">
                    <button
                      onClick={() => setCategory("")}
                      className={`flex items-center w-full text-left font-body text-sm py-2.5 px-4 rounded-lg transition-all ${!categoryFilter ? "bg-gray-600 text-white font-bold shadow-md" : "text-gray-500 hover:bg-gray-50 hover:text-gray-900 font-medium"}`}
                    >
                      <span className="w-5"></span>
                      {t("shop.all_products")}
                    </button>
                    {dbCategories.map((cat) => (
                      <button
                        key={cat.id}
                        onClick={() => setCategory(cat.slug)}
                        className={`flex items-center w-full text-left font-body text-sm py-2.5 px-4 rounded-lg transition-all ${categoryFilter === cat.slug ? "bg-gray-600 text-white font-bold shadow-md" : "text-gray-500 hover:bg-gray-50 hover:text-gray-900 font-medium"}`}
                      >
                        {cat.image_url ? (
                          <img
                            src={cat.image_url}
                            alt=""
                            className="w-5 h-5 inline-block mr-2.5 rounded object-cover shadow-sm"
                          />
                        ) : (
                          <span className="w-7"></span>
                        )}
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="font-heading font-extrabold uppercase tracking-widest text-[13px] mb-5 text-gray-900 border-b border-gray-100 pb-3">
                    {t("shop.price")}
                  </h3>
                  <div className="flex gap-3 items-center font-body text-sm">
                    <input
                      type="number"
                      value={priceRange[0] || ""}
                      onChange={(e) =>
                        setPriceRange([+e.target.value, priceRange[1]])
                      }
                      className="w-full px-4 py-3 bg-gray-50 border border-transparent text-sm text-gray-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-neon/30 focus:border-neon rounded-xl transition-all font-medium"
                      placeholder="Min"
                    />
                    <span className="text-gray-300 font-bold">–</span>
                    <input
                      type="number"
                      value={priceRange[1] || ""}
                      onChange={(e) =>
                        setPriceRange([priceRange[0], +e.target.value])
                      }
                      className="w-full px-4 py-3 bg-gray-50 border border-transparent text-sm text-gray-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-neon/30 focus:border-neon rounded-xl transition-all font-medium"
                      placeholder="Max"
                    />
                  </div>
                </div>
              </div>
            </aside>

            <div className="flex-1 min-w-0">
              <div className="flex flex-col lg:flex-row gap-2.5 lg:gap-4 mb-3 md:mb-5 items-center justify-between">
                <div className="relative flex-1 group w-full">
                  <Search className="absolute start-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 group-focus-within:text-gray-700 transition-colors" />
                  <input
                    type="text"
                    placeholder="Search by product name, description, SKU..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full ps-11 pe-4 py-2.5 bg-white border border-gray-200 font-body text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-gray-300 focus:border-gray-300 transition-all rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-2.5 shrink-0 w-full lg:w-auto">
                  <div className="flex-1 lg:w-44">
                    <SearchableSelect
                      options={[
                        { value: "newest", label: "Newest First" },
                        { value: "price_asc", label: "Price: Low to High" },
                        { value: "price_desc", label: "Price: High to Low" },
                      ]}
                      value={sortBy}
                      onValueChange={setSortBy}
                      searchPlaceholder="Search sort..."
                      className="bg-white border-gray-200 text-gray-700 text-sm font-medium rounded-lg"
                    />
                  </div>
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className="flex items-center gap-2 px-4 py-2.5 border border-gray-200 bg-white font-medium text-sm text-gray-700 hover:bg-gray-50 transition-colors md:hidden rounded-lg shadow-sm"
                  >
                    <SlidersHorizontal className="w-4 h-4" /> Filters
                  </button>
                </div>
              </div>
              <p className="font-body text-xs md:text-sm text-gray-500 mb-3 md:mb-5">
                {filtered.length} {t("shop.products_found")}
              </p>
              {isLoading ? (
                <div className="flex justify-center items-center py-20">
                  <Loader2 className="w-10 h-10 animate-spin text-neon" />
                </div>
              ) : filtered.length > 0 ? (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[1600px]:grid-cols-5 min-[2100px]:grid-cols-6 gap-2.5 lg:gap-4">
                    {filtered.slice(0, visibleCount).map((product) => (
                      <ProductCard key={product.id} product={product} />
                    ))}
                  </div>

                  {visibleCount < filtered.length && (
                    <div
                      ref={loadMoreRef}
                      className="mt-12 flex justify-center items-center gap-2 text-primary py-4"
                    >
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span className="font-body text-sm font-medium tracking-wide">
                        Loading more products...
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-20">
                  <p className="font-heading text-2xl uppercase font-bold mb-2 text-foreground">
                    {t("shop.no_results")}
                  </p>
                  <p className="font-body text-sm text-muted-foreground">
                    {t("shop.adjust_filters")}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default ShopPage;
