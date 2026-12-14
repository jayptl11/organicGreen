import { describe, expect, it } from "vitest";
import { formatProductDetails, parseIngredientList, parseProductDetails } from "@/lib/product-details";
import { demoProducts } from "@/lib/seed";

describe("structured product details", () => {
  it("parses seeded feed labels into overview and 4 blocks with natural Vietnamese text", () => {
    const product = demoProducts.find((item) => item.code === "102A")!;
    const parsed = parseProductDetails(product.details, product.category);
    expect(parsed.fields.overview).toContain("102A dùng cho đàn lợn siêu nạc");
    expect(parsed.fields.nutrition).toMatch(/^Protein thô tối thiểu 14%/);
    expect(parsed.fields.ingredients).toMatch(/^Ngô, khô đậu/);
    expect(parsed.fields.usage).toMatch(/^Cho ăn trực tiếp theo hướng dẫn trên bao/);
    expect(parsed.fields.storage).toMatch(/^Bảo quản nơi khô mát/);
    expect(parsed.blocks.map((block) => block.key)).toEqual(["nutrition", "ingredients", "usage", "storage"]);
  });

  it("round-trips structured admin fields cleanly without losing data", () => {
    const input = {
      overview: "Dùng cho heo thịt từ 30 kg đến xuất chuồng.",
      nutrition: "Protein thô >= 15%, năng lượng 3250 kcal/kg.",
      ingredients: "Ngô, khô đậu tương, vitamin và khoáng chất.",
      usage: "Cho ăn trực tiếp theo khẩu phần ghi trên bao.",
      storage: "Nơi khô ráo, tránh ánh nắng trực tiếp.",
      extra: "Đóng bao 25 kg.",
    };
    const serialized = formatProductDetails(input, "thuc-an");
    const reparsed = parseProductDetails(serialized, "thuc-an");
    expect(reparsed.fields).toEqual(input);
    expect(reparsed.blocks).toHaveLength(4);
    expect(reparsed.extra).toEqual(["Đóng bao 25 kg."]);
  });

  it("keeps multiple paragraphs and headings written inside the usage field together", () => {
    const input = {
      overview: "Dành cho heo thịt.\n\nChọn theo khối lượng đàn.",
      nutrition: "", ingredients: "",
      usage: "cho ăn theo nhãn.\n\nChỉ áp dụng khi đủ cân.\n\n## Bảo quản\nGhi chú in trên hướng dẫn.",
      storage: "Để nơi khô ráo.",
      extra: "Thành phần: xem loại bao đã đặt.",
    };
    const parsed = parseProductDetails(formatProductDetails(input, "thuc-an"));
    expect(parsed.fields).toEqual(input);
    expect(parsed.blocks.map(({ key, text }) => [key, text])).toEqual([["usage", input.usage], ["storage", input.storage]]);
    expect(parsed.extra).toEqual([input.extra]);
  });

  it("groups the existing 1101S copy while keeping the nutrition attribution", () => {
    const nutrition = "Theo nhãn bao bì, độ ẩm tối đa 14%, protein thô tối thiểu 18,5%.";
    const raw = `${nutrition}\n\nNguyên liệu gồm ngô, khô đậu, ngô đùn.`;
    const parsed = parseProductDetails(raw);
    expect(parsed.blocks.map(({ key, text }) => [key, text])).toEqual([
      ["nutrition", nutrition], ["ingredients", "Ngô, khô đậu, ngô đùn."],
    ]);
    expect(parsed.fields.usage).toBe("");
    expect(parsed.fields.storage).toBe("");
  });

  it("parses single-newline Excel cells and omits empty blocks", () => {
    const excelText = [
      "Sản phẩm dùng cho gà giai đoạn úm.",
      "Chỉ tiêu dinh dưỡng: Protein thô 20,5%.",
      "Bảo quản: Để nơi thoáng mát.",
    ].join("\n");
    const parsed = parseProductDetails(excelText, "thuc-an");
    expect(parsed.fields.overview).toBe("Sản phẩm dùng cho gà giai đoạn úm.");
    expect(parsed.fields.nutrition).toBe("Protein thô 20,5%.");
    expect(parsed.fields.ingredients).toBe("");
    expect(parsed.fields.usage).toBe("");
    expect(parsed.fields.storage).toBe("Để nơi thoáng mát.");
    expect(parsed.blocks.map((block) => block.key)).toEqual(["nutrition", "storage"]);
  });

  it("supports category-specific labels for non-feed categories", () => {
    const input = {
      overview: "Hệ thống máng ăn tự động bằng inox.",
      nutrition: "Dung tích 45 kg, inox 304 dày 1.2 mm.",
      ingredients: "Thân inox 304, đế nhựa nguyên sinh.",
      usage: "Lắp cố định giữa chuồng, điều chỉnh khe xả cám.",
      storage: "Vệ sinh khô sau mỗi lứa nuôi.",
      extra: "",
    };
    const serialized = formatProductDetails(input, "cong-nghe");
    const reparsed = parseProductDetails(serialized, "cong-nghe");
    expect(reparsed.fields).toEqual(input);
    expect(reparsed.blocks[0].title).toBe("Thông số kỹ thuật");
  });

  it("parses ingredient copy into clean deduplicated Vietnamese list items", () => {
    const product = demoProducts.find((item) => item.code === "1102S+")!;
    const parsed = parseProductDetails(product.details, product.category);
    expect(parseIngredientList(parsed.fields.ingredients)).toEqual([
      "Ngô",
      "Lúa mì",
      "Cám mì",
      "Khô đậu tương",
      "Khoáng",
      "Premix vitamin",
      "Axit amin",
      "Dầu thực vật",
      "Đậu tương lên men",
    ]);
  });
});
