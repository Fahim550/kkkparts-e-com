import { describe, it, expect } from "vitest";
import { buildProductGalleryList, resolveProductImages } from "@/lib/product-images";

describe("product-images helpers", () => {
  it("puts image_url first and appends deduplicated gallery images", () => {
    const result = resolveProductImages({
      image_url: "https://cdn.example.com/main.jpg",
      images: [
        "https://cdn.example.com/main.jpg",
        "https://cdn.example.com/side.jpg",
        "https://cdn.example.com/back.jpg",
        "https://cdn.example.com/side.jpg",
      ],
    });

    expect(result.image).toBe("https://cdn.example.com/main.jpg");
    expect(result.images).toEqual([
      "https://cdn.example.com/main.jpg",
      "https://cdn.example.com/side.jpg",
      "https://cdn.example.com/back.jpg",
    ]);
  });

  it("preserves gallery images even when image_url is missing", () => {
    const result = resolveProductImages({
      image_url: null,
      images: ["https://cdn.example.com/1.jpg", "https://cdn.example.com/2.jpg"],
    });

    expect(result.image).toBe("https://cdn.example.com/1.jpg");
    expect(result.images).toEqual([
      "https://cdn.example.com/1.jpg",
      "https://cdn.example.com/2.jpg",
    ]);
  });

  it("falls back when both image_url and images are empty", () => {
    const result = resolveProductImages(
      { image_url: "", images: [] },
      "/placeholder.svg",
    );

    expect(result.image).toBe("/placeholder.svg");
    expect(result.images).toEqual(["/placeholder.svg"]);
  });

  it("buildProductGalleryList ignores blank entries without adding fallback", () => {
    expect(
      buildProductGalleryList(" ", ["", "https://cdn.example.com/a.jpg"], null),
    ).toEqual(["https://cdn.example.com/a.jpg"]);
  });
});
