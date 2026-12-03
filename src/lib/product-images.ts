/**
 * Deduplicates and orders product images with the primary card image first.
 */
export function buildProductGalleryList(
  imageUrl?: string | null,
  galleryImages?: string[] | null,
  legacyImage?: string | null,
): string[] {
  const candidates: string[] = [];

  const pushUnique = (url?: string | null) => {
    if (typeof url !== "string") return;
    const trimmed = url.trim();
    if (!trimmed || candidates.includes(trimmed)) return;
    candidates.push(trimmed);
  };

  pushUnique(imageUrl);
  pushUnique(legacyImage);

  if (Array.isArray(galleryImages)) {
    for (const img of galleryImages) {
      pushUnique(img);
    }
  }

  return candidates;
}

/**
 * Resolves the primary card image and full detail gallery list for storefront/dealer views.
 */
export function resolveProductImages(
  product: {
    image_url?: string | null;
    image?: string | null;
    images?: string[] | null;
  },
  fallback: string = "/placeholder.svg",
): { image: string; images: string[] } {
  const combined = buildProductGalleryList(
    product.image_url,
    product.images,
    product.image,
  );

  if (combined.length === 0) {
    return { image: fallback, images: [fallback] };
  }

  return {
    image: combined[0],
    images: combined,
  };
}
