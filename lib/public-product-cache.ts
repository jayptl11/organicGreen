import { unstable_cache } from "next/cache";
import type { Category } from "./catalog";
import { localDemo } from "./config";
import { listProductCards, listProducts, publishedProduct } from "./data";

export const publicProductTag = "og-public-products";
const cachedProducts = unstable_cache(listProducts, [publicProductTag], { tags: [publicProductTag], revalidate: 60 });
const cachedCards = unstable_cache(listProductCards, ["og-product-cards"], { tags: [publicProductTag], revalidate: 60 });
const cachedDetail = unstable_cache(async (slug: string) => {
  const product = await publishedProduct(slug);
  if (!product) throw missingProduct;
  return product;
}, ["og-product-detail"], { tags: [publicProductTag], revalidate: 60 });
const missingProduct = new Error("Product not found");

export function readPublicProducts() {
  return localDemo() ? listProducts() : cachedProducts();
}

export function readPublicProductCards(category: Category) {
  return localDemo() ? listProductCards(category) : cachedCards(category);
}

export async function readPublicProduct(slug: string) {
  if (!/^[a-z0-9][a-z0-9-]{0,159}$/.test(slug)) return null;
  if (localDemo()) return publishedProduct(slug);
  try { return await cachedDetail(slug); }
  catch (error) { if (error === missingProduct) return null; throw error; }
}
