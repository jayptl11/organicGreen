import type { Category, Product, ProductImage, ProductImageView } from "./catalog";

type Artwork = {
  width: number;
  height: number;
  edges: [frontStart: number, frontEnd: number, backStart: number, backEnd: number];
  top: number;
  bottom: number;
  paper?: string;
};

// The supplied sheets place the front and back side by side. Coordinates exclude the print borders.
const artwork: Readonly<Record<string, Artwork>> = {
  baby: { width: 2147, height: 1633, edges: [13, 1064, 1094, 2145], top: 179, bottom: 1576, paper: "#f3a4c3" },
  "1101s": { width: 2144, height: 1841, edges: [19, 1078, 1083, 2142], top: 208, bottom: 1660, paper: "#dcaab5" },
  "1102s-plus": { width: 2144, height: 1648, edges: [8, 1068, 1082, 2142], top: 151, bottom: 1615 },
  "800i": { width: 2560, height: 1700, edges: [2, 1277, 1282, 2558], top: 99, bottom: 1689 },
  "800ii": { width: 2199, height: 1414, edges: [1, 1095, 1100, 2196], top: 32, bottom: 1409 },
  "win-54": { width: 2113, height: 1746, edges: [1, 1048, 1062, 2110], top: 130, bottom: 1705 },
  "win-55": { width: 2101, height: 1800, edges: [1, 1046, 1052, 2098], top: 113, bottom: 1744 },
  "win-74s": { width: 2126, height: 1703, edges: [8, 1015, 1019, 2124], top: 148, bottom: 1680 },
  "win-75s": { width: 2173, height: 1600, edges: [21, 1083, 1109, 2170], top: 82, bottom: 1590 },
  "win-5": { width: 2144, height: 1841, edges: [18, 1078, 1083, 2142], top: 200, bottom: 1690 },
  "gt3-plus": { width: 2560, height: 2195, edges: [2, 1276, 1283, 2558], top: 220, bottom: 2130, paper: "#fdf50c" },
  "102a": { width: 2144, height: 1841, edges: [1, 1078, 1083, 2142], top: 220, bottom: 1680 },
};

export function packagingArtwork(imageUrl: string | null) {
  const match = imageUrl?.match(/^\/assets\/packaging\/([a-z0-9-]+)\.webp$/);
  return match && Object.hasOwn(artwork, match[1]) ? artwork[match[1]] : null;
}

export const productImageLimit = 6;
export const productImageMaxBytes = 2 * 1024 * 1024;
export const productImagesMaxUpload = 3 * 1024 * 1024;
export const productImageViews = { photo: "Ảnh thường", front: "Mặt trước bao", back: "Mặt sau bao" } as const;

export function supportsPackagingViews(category: Category) {
  return category === "thuc-an";
}

export function normalizeProductImageView(category: Category, view: ProductImageView): ProductImageView {
  return supportsPackagingViews(category) ? view : "photo";
}

export function productImages(item?: (Pick<Product, "image_url" | "images"> & Partial<Pick<Product, "category">>) | null): ProductImage[] {
  const normalize = (list: ProductImage[]) =>
    item?.category && !supportsPackagingViews(item.category)
      ? list.map((image) => (image.view === "photo" ? image : { ...image, view: "photo" as const }))
      : list;
  if (item?.images?.length) {
    const front = item.images.find(image => image.view === "front") ?? item.images.find(image => image.view !== "back");
    return normalize(item.images.filter(image => image.view !== "back" || !front || image.url !== front.url ||
      (front.crop === "front" && image.crop === "back" && Boolean(packagingArtwork(image.url)))));
  }
  if (!item?.image_url) return [];
  const url = item.image_url === "/assets/1101s.png" ? "/assets/packaging/1101s.webp" : item.image_url;
  if (packagingArtwork(url)) return normalize([{ url, view: "front", crop: "front" }, { url, view: "back", crop: "back" }]);
  return [{ url, view: "photo" }];
}
