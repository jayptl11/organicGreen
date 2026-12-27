import { createHash } from "node:crypto";
import { animals, categories, productCodePattern, type Animal, type Category, type ProductInput } from "./catalog";

export function field(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function codeKey(value: string) {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

export function productSlug(code: string) {
  const normalized = codeKey(code).toLowerCase();
  if (/^[a-z0-9]+$/.test(normalized)) return normalized;
  const plain = normalized.replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");
  const suffix = createHash("sha256").update(normalized).digest("hex").slice(0, 12);
  return plain + "--" + suffix;
}

export function parseProduct(raw: Record<keyof ProductInput, string>) {
  const code = codeKey(raw.code);
  const issues: string[] = [];
  if (!productCodePattern.test(code)) {
    issues.push("Mã sản phẩm chỉ dùng chữ không dấu A–Z, số, khoảng trắng hoặc + _ . -, dài 1–40 ký tự và bắt đầu bằng chữ hoặc số.");
  }
  if (!raw.name || raw.name.length > 160) issues.push("Tên sản phẩm phải dài 1–160 ký tự.");
  if (!Object.hasOwn(categories, raw.category)) issues.push("Danh mục không hợp lệ.");
  if (raw.animal && !Object.hasOwn(animals, raw.animal)) issues.push("Mã vật nuôi không hợp lệ.");
  if (raw.stage && !raw.animal) issues.push("Chọn vật nuôi nếu có giai đoạn.");
  if (raw.stage.length > 80 || raw.group_name.length > 80) issues.push("Giai đoạn và nhóm tối đa 80 ký tự.");
  if (raw.summary.length > 600 || raw.details.length > 8000) issues.push("Mô tả ngắn tối đa 600 ký tự và chi tiết tối đa 8.000 ký tự.");
  const product: ProductInput = {
    code, name: raw.name, category: raw.category as Category, animal: raw.animal as Animal || null,
    stage: raw.stage || null, group_name: raw.group_name || null, summary: raw.summary || null, details: raw.details || null,
  };
  return { issues, product };
}

export async function imageFile(file: File) {
  if (file.size > 2 * 1024 * 1024) throw new Error("Ảnh phải nhỏ hơn hoặc bằng 2 MB.");
  const data = Buffer.from(await file.arrayBuffer());
  if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { data, ext: "png", mime: "image/png" };
  }
  if (data.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return { data, ext: "jpg", mime: "image/jpeg" };
  if (data.subarray(0, 4).toString() === "RIFF" && data.subarray(8, 12).toString() === "WEBP") {
    return { data, ext: "webp", mime: "image/webp" };
  }
  throw new Error("Chọn ảnh PNG, JPEG hoặc WebP.");
}
