import type { Animal, Product } from "./catalog";

type Feed = Pick<Product, "code" | "slug" | "name" | "animal" | "stage" | "summary" | "details" | "image_url">;
const groups: Partial<Record<Animal, string>> = { heo: "Thức ăn cho heo", ga: "Thức ăn cho gà", "ngan-vit": "Thức ăn cho ngan / vịt" };
const storageNote = "Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.";
const usage = "Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.";
const cornBlend = "Nhãn liệt kê ngô, khô đậu, ngô đùn, đậu tương lên men, dầu thực vật, khoáng, premix, vitamin và axit amin.";
const wheatBlend = "Nhãn liệt kê ngô, lúa mì, cám mì, khô đậu tương, khoáng, premix vitamin, axit amin và dầu thực vật.";

function seed(id: number, feed: Feed): Product {
  return { ...feed, id: "00000000-0000-4000-8000-" + String(id).padStart(12, "0"), category: "thuc-an",
    group_name: feed.animal ? groups[feed.animal] ?? null : null, status: "published", updated_at: "2026-12-05T00:00:00Z" };
}

// The measurement values below are transcribed from the back panels supplied in 1.docx.
function label(id: number, code: string, slug: string, name: string, animal: Animal, stage: string, summary: string,
  target: string, protein: string, energy: number, ingredients: string, directions = usage) {
  return seed(id, { code, slug, name, animal, stage, summary, image_url: `/assets/packaging/${slug}.webp`,
    details: [target, `Chỉ tiêu trên nhãn. Protein thô tối thiểu ${protein}%, năng lượng trao đổi tối thiểu ${energy} kcal/kg, độ ẩm tối đa 14%.`,
      ingredients, directions, storageNote].join("\n\n") });
}

export const demoProducts: Product[] = [
  label(6, "BABY", "baby", "Hỗn hợp đặc biệt cho lợn con từ 7 ngày tuổi đến 15 kg", "heo", "Tập ăn",
    "Thức ăn hỗn hợp cho lợn con từ 7 ngày tuổi đến 15 kg, dùng ở giai đoạn bắt đầu tập ăn.",
    "BABY dành cho lợn con từ 7 ngày tuổi đến khi đạt 15 kg.", "20", 3300, cornBlend),
  label(1, "1101S", "1101s", "Hỗn hợp cho lợn con từ 7 ngày tuổi đến 20 kg", "heo", "Tập ăn",
    "Thức ăn hỗn hợp dùng trong giai đoạn tập ăn cho lợn con từ 7 ngày tuổi đến 20 kg.",
    "1101S dành cho lợn con từ 7 ngày tuổi đến khi đạt 20 kg.", "18,5", 3250, cornBlend),
  label(2, "1102S+", "1102s-plus", "Hỗn hợp cho lợn siêu nạc từ 8 đến 20 kg", "heo", "Sau cai sữa",
    "Thức ăn hỗn hợp cho lợn siêu nạc trong khoảng 8–20 kg. Chọn theo khối lượng đàn.",
    "Dùng cho lợn siêu nạc có khối lượng từ 8 đến 20 kg.", "18", 3200, wheatBlend + " Nhãn cũng ghi đậu tương lên men."),
  label(7, "800I", "800i", "Hỗn hợp cho lợn nái mang thai", "heo", "Nái mang thai",
    "Thức ăn hỗn hợp dành cho lợn nái trong thời kỳ mang thai.", "Mã 800I dành riêng cho giai đoạn nái mang thai.",
    "14", 2800, wheatBlend + " Nhãn cũng ghi đậu tương lên men."),
  label(8, "800II", "800ii", "Hỗn hợp cho lợn nái nuôi con", "heo", "Nái nuôi con",
    "Thức ăn hỗn hợp cho lợn nái đang nuôi con.", "Mã 800II dùng trong giai đoạn nái nuôi con.", "16", 3000, cornBlend + " Nhãn cũng ghi lúa mì và cám mì."),
  label(4, "WIN54", "win-54", "Hỗn hợp cho gà trắng siêu thịt từ 1 đến 14 ngày tuổi", "ga", "Gà con",
    "Thức ăn hỗn hợp cho gà trắng siêu thịt trong 14 ngày đầu.", "WIN54 dùng cho gà trắng siêu thịt từ 1 đến 14 ngày tuổi.",
    "20,5", 3000, wheatBlend),
  label(9, "WIN55", "win-55", "Hỗn hợp cho gà trắng siêu thịt từ 15 đến 28 ngày tuổi", "ga", "15–28 ngày tuổi",
    "Thức ăn hỗn hợp cho gà trắng siêu thịt ở giai đoạn 15–28 ngày tuổi.", "WIN55 dùng cho gà trắng siêu thịt từ ngày 15 đến ngày 28.",
    "19", 3000, wheatBlend),
  label(10, "WIN74S", "win-74s", "Hỗn hợp viên cho vịt, ngan siêu thịt từ 1 đến 21 ngày tuổi", "ngan-vit", "Ngan / vịt con",
    "Thức ăn hỗn hợp dạng viên cho vịt và ngan siêu thịt trong 21 ngày đầu.", "WIN74S dùng cho vịt và ngan siêu thịt từ 1 đến 21 ngày tuổi.",
    "19", 3000, wheatBlend),
  label(11, "WIN75S", "win-75s", "Hỗn hợp viên cho vịt, ngan siêu thịt từ 22 ngày tuổi đến xuất bán", "ngan-vit", "Từ 22 ngày tuổi đến xuất bán",
    "Thức ăn hỗn hợp dạng viên cho vịt và ngan siêu thịt từ ngày 22 đến xuất bán.", "WIN75S dùng ở giai đoạn từ 22 ngày tuổi đến xuất bán.",
    "17", 2900, wheatBlend),
  label(12, "WIN5", "win-5", "Hỗn hợp đặc biệt cho heo con tập ăn", "heo", "Tập ăn",
    "Thức ăn hỗn hợp cho heo con ở giai đoạn tập ăn.", "WIN5 dành cho heo con đang làm quen với thức ăn.", "20", 3350, cornBlend),
  label(13, "GT3 PLUS", "gt3-plus", "Hỗn hợp cho gà vỗ béo", "ga", "Vỗ béo",
    "Thức ăn hỗn hợp cho gà trong giai đoạn vỗ béo.", "GT3 PLUS dùng cho gà ở giai đoạn vỗ béo theo công dụng ghi trên nhãn.",
    "19", 3050, wheatBlend + " Nhãn cũng ghi đậu tương lên men."),
  label(14, "102A", "102a", "Hỗn hợp cho lợn siêu nạc từ 30 kg đến xuất bán", "heo", "Từ 30 kg đến xuất bán",
    "Thức ăn hỗn hợp cho lợn siêu nạc từ 30 kg đến xuất bán.", "102A dùng cho đàn lợn siêu nạc trong giai đoạn nuôi từ 30 kg đến lúc xuất bán.",
    "14", 3270, cornBlend),
  seed(3, { code: "LN1 PLUS", slug: "ln1-plus", name: "Hỗn hợp cho heo nái mang thai", animal: "heo", stage: "Nái mang thai",
    summary: "Thức ăn hỗn hợp dành cho heo nái ở giai đoạn mang thai.",
    details: "LN1 PLUS thuộc nhóm thức ăn cho heo nái mang thai. Liên hệ tư vấn để đối chiếu quy cách, chỉ tiêu dinh dưỡng và cách dùng trên nhãn đang lưu hành.", image_url: "/assets/ln1.png" }),
  seed(5, { code: "VT1", slug: "vt1", name: "Hỗn hợp viên cho vịt, ngan từ 1–21 ngày", animal: "ngan-vit", stage: "Ngan / vịt con",
    summary: "Thức ăn hỗn hợp dạng viên cho vịt và ngan từ 1 đến 21 ngày tuổi.",
    details: "VT1 dành cho giai đoạn vịt, ngan con 1–21 ngày tuổi. Liên hệ tư vấn để đối chiếu chỉ tiêu dinh dưỡng và hướng dẫn trên nhãn đang lưu hành.", image_url: "/assets/vt1.png" }),
];
