import { unstable_cache } from "next/cache";
import { localDemo } from "./config";
import { listProducts } from "./data";

export const publicProductTag = "og-public-products";
const cachedProducts = unstable_cache(listProducts, [publicProductTag], { tags: [publicProductTag], revalidate: 60 });

export function readPublicProducts() {
  return localDemo() ? listProducts() : cachedProducts();
}
