import { useLanguage } from "@/context/LanguageContext";
import { DbCategory } from "@/hooks/useCategories";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

interface HomeCategoriesProps {
  categories: DbCategory[];
}

const fallbackImage =
  "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=800&q=80";

export const HomeCategories = ({ categories }: HomeCategoriesProps) => {
  const { t } = useLanguage();

  const getCategoryImage = (slug: string, imageUrl: string | null) =>
    imageUrl || fallbackImage;

  return (
    <section className="py-8 bg-gray-50/50">
      <div className="container mx-auto px-4 lg:px-8">
        <div className="flex flex-row items-end justify-between mb-8 gap-2">
          <div>
            <span className="text-neon font-body text-[10px] sm:text-xs font-bold tracking-[0.1em] sm:tracking-[0.2em] mb-1 sm:mb-2 flex items-center gap-1.5 sm:gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-neon animate-pulse"></div>
              Top Categories
            </span>
            <h2 className="heading-display text-[16px] sm:text-2xl md:text-3xl font-semibold text-gray-900 tracking-tight capitalize">
              {String(t("categories.title")).toLowerCase()}
            </h2>
          </div>
          <Link
            to="/parts"
            className="flex items-center gap-1.5 sm:gap-2 font-body text-[10px] sm:text-xs font-bold tracking-wider sm:tracking-[0.1em] text-gray-900 hover:text-neon transition-all group shrink-0 pb-0.5 sm:pb-0"
          >
            {t("categories.all")}{" "}
            <span className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center group-hover:bg-neon group-hover:border-neon group-hover:text-white transition-all shadow-sm">
              <ChevronRight className="w-3 h-3 sm:w-4 sm:h-4" />
            </span>
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 min-[1600px]:grid-cols-6 min-[2100px]:grid-cols-7 gap-3.5 sm:gap-4 md:gap-5">
          {categories.map((cat) => (
            <div key={cat.id} className="group cursor-pointer">
              <Link
                to={`/parts?category=${cat.slug}`}
                className="group flex flex-col w-full h-full bg-white rounded-xl overflow-hidden shadow-[0_4px_15px_rgba(0,0,0,0.08)] hover:shadow-[0_12px_28px_rgba(37,99,235,0.18)] hover:-translate-y-1 transition-all duration-300 border border-sky-200/70 hover:border-blue-400/70"
              >
                {/* Top Image Showcase - matching ProductCard image styling */}
                <div className="relative aspect-square w-full overflow-hidden bg-background">
                  <img
                    src={getCategoryImage(cat.slug, cat.image_url)}
                    alt={cat.name}
                    width="400"
                    height="400"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                </div>

                {/* Light Eye-Catching Name Bar Plate */}
                <div className="flex-1 w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-gradient-to-r from-sky-200/90 via-blue-100 to-cyan-100/90 group-hover:from-blue-600 group-hover:via-blue-500 group-hover:to-sky-500 transition-all duration-300 flex items-center justify-between gap-2 relative border-t border-sky-300/70 group-hover:border-blue-500 min-h-[58px] sm:min-h-[66px]">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-heading font-extrabold text-[11px] sm:text-[13px] md:text-[14px] text-slate-900 group-hover:text-white tracking-wider uppercase leading-tight line-clamp-2 h-[2.5em] flex items-center transition-colors">
                      {cat.name}
                    </h3>
                  </div>

                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-neon text-white group-hover:bg-white group-hover:text-blue-600 flex items-center justify-center shrink-0 transition-all duration-300 shadow-sm group-hover:scale-105">
https://kkkparts.com/admin/products                    <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 group-hover:translate-x-0.5 transition-transform duration-300" />
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default HomeCategories;
