import type { Product } from "./catalog";

function seed(id: string, data: Omit<Product, "id" | "status" | "category" | "slug" | "summary" | "details" | "image_url" | "updated_at">): Product {
  return {
    ...data,
    id: "00000000-0000-4000-8000-00000000000" + id,
    slug: data.code.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    category: "thuc-an", status: "published", summary: null, details: null,
    image_url: null, updated_at: "2026-11-26T00:00:00.000Z",
  };
}

export const demoProducts: Product[] = [
  {
    ...seed("1", { code: "1101S", name: "Hỗn hợp cho lợn tập ăn đến 20 kg", animal: "heo", stage: "Tập ăn", group_name: "Thức ăn cho heo" }),
    image_url: "/assets/1101s.png",
    summary: "Hỗn hợp cho lợn tập ăn đến 20 kg. Bao 25 kg theo hồ sơ sản phẩm cũ.",
    details: "Thành phần chính gồm ngô hạt, ngô lên men, tấm, khô đậu nành, cám gạo, bột cá, bột thịt xương, premix khoáng và vitamin.\n\nProtein thô tối thiểu 18,5%. Độ ẩm tối đa 13%. Thông tin cần đối chiếu với nhãn đang lưu hành.",
  },
  {
    ...seed("2", { code: "1102S+ PLUS", name: "Hỗn hợp cho heo siêu nạc từ 8–20 kg", animal: "heo", stage: "Sau cai sữa", group_name: "Thức ăn cho heo" }),
    image_url: "/assets/1102s.png",
  },
  {
    ...seed("3", { code: "LN1 PLUS", name: "Hỗn hợp cho heo nái mang thai", animal: "heo", stage: "Nái mang thai", group_name: "Thức ăn cho heo" }),
    image_url: "/assets/ln1.png",
  },
  {
    ...seed("4", { code: "WIN 54", name: "Hỗn hợp cho gà trắng từ 1–14 ngày tuổi", animal: "ga", stage: "Gà con", group_name: "Thức ăn cho gà" }),
    image_url: "/assets/win54.png",
  },
  {
    ...seed("5", { code: "VT1", name: "Hỗn hợp viên cho vịt, ngan từ 1–21 ngày", animal: "ngan-vit", stage: "Ngan / vịt con", group_name: "Thức ăn cho ngan / vịt" }),
    image_url: "/assets/vt1.png",
  },
];
