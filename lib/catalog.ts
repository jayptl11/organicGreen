export const categories = {
  "thuc-an": { name: "Thức ăn chăn nuôi", copy: "Tra cứu theo vật nuôi và từng giai đoạn." },
  "thu-y": { name: "Thuốc thú y", copy: "Xem thông tin sản phẩm và trao đổi nhu cầu tại trại." },
  "cong-nghe": { name: "Công nghệ chăn nuôi", copy: "Phần mềm và thiết bị tích hợp AI hỗ trợ vận hành." },
} as const;

export const animals = {
  heo: "Heo", ga: "Gà", "ngan-vit": "Ngan / vịt", "trau-bo": "Trâu / bò", khac: "Khác",
} as const;

export const productStatuses = { draft: "Nháp", published: "Công khai", hidden: "Ẩn" } as const;
export const productCodePattern = /^[A-Z0-9][A-Z0-9 +_.-]{0,39}$/;
export const productCodeRuleHint =
  "Dùng chữ không dấu A–Z, số, khoảng trắng hoặc + _ . - với độ dài 1–40 ký tự. Bắt đầu bằng chữ hoặc số.";
export const leadStatuses = {
  new: "Mới", contacted: "Đã liên hệ", won: "Đã chốt", lost: "Không chốt",
} as const;

export type Category = keyof typeof categories;
export type Animal = keyof typeof animals;
export type ProductStatus = keyof typeof productStatuses;
export type LeadStatus = keyof typeof leadStatuses;
export type ProductImageView = "photo" | "front" | "back";
export type ProductImage = { url: string; view: ProductImageView; crop?: "front" | "back" };

export type ProductInput = {
  code: string;
  name: string;
  category: Category;
  animal: Animal | null;
  stage: string | null;
  group_name: string | null;
  summary: string | null;
  details: string | null;
};

export type Product = ProductInput & {
  featured_rank?: number | null;
  id: string;
  slug: string;
  image_url: string | null;
  images?: ProductImage[];
  status: ProductStatus;
  updated_at: string;
  deleted_at?: string | null;
};

export type ProductCardData = Pick<Product, "id" | "slug" | "code" | "name" | "category" | "animal" | "stage" | "group_name" | "image_url" | "images" | "featured_rank">;

export function featuredFeed(products: ProductCardData[]) {
  return [...products].sort((a, b) => (a.featured_rank ?? 1000) - (b.featured_rank ?? 1000)
    || a.code.localeCompare(b.code, "vi", { numeric: true })).slice(0, 3);
}

export type LeadInput = {
  from_chat?: boolean;
  chat_session_id?: string | null;
  name: string;
  phone: string;
  product_id: string | null;
  product_label: string | null;
  message: string | null;
};

export type Lead = LeadInput & { id: string; status: LeadStatus; notes?: string | null; created_at: string };

export type Query = Record<string, string | string[] | undefined>;

export function param(query: Query, key: string) {
  const value = query[key];
  return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 160) || "";
}

export function catalogUrl(values: Record<string, string>) {
  const query = new URLSearchParams(Object.entries(values).filter(([, value]) => value));
  return "/san-pham" + (query.size ? "?" + query.toString() : "");
}

export function dupeKey(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d");
}

export function labelFor(product: Product) {
  return product.code + " – " + product.name;
}

export function dateInVietnam(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));
}
