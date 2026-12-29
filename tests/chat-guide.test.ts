import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { defaultGuide, findFAQ, validateGuide, contactPreference, mergeFAQ } from "@/lib/chat-guide";
import { parseFAQFile } from "@/lib/chat-guide-excel";

const price = {
  question: "Giá cám bao nhiêu?",
  answer: "Giá tùy khu vực.",
  aliases: "Cho mình xem bảng giá",
  enabled: true,
};
const shipping = { question: "Có giao hàng tận nơi không?", answer: "Cần địa chỉ giao.", aliases: "", enabled: true };
describe("Hỏi đáp mẫu", () => {
  it.each(["xin giá", "cám bn tiền", "báo giá cho a", "cho mình xem bảng giá"])("hiểu %s", (input) => {
    expect(findFAQ([price, shipping], input)).toBe(price);
  });
  it.each(["ship tận nơi k", "co giao hang tann noi ko", "giao hàng tận nơi không"])(
    "khớp câu giao hàng %s",
    (input) => {
      expect(findFAQ([price, shipping], input)).toBe(shipping);
    },
  );
  it("distinguishes poultry, price and significant product suffixes",()=>{
    expect(findFAQ([price],"gia cầm")).toBeUndefined();
    expect(findFAQ([price],"giá cám")).toBe(price);
    const plus={...price,question:"Giá 1102S+"};
    expect(findFAQ([plus],"giá 1102S")).toBeUndefined();
    expect(findFAQ([plus],"giá 1102S+")).toBe(plus);
    expect(findFAQ([shipping],"Bên mình ship về tận nhà được không?")).toBe(shipping);
  });
  it("merges without overwriting unrelated or disabled answers",()=>{
    const old={...price,enabled:false};
    const changed={...price,answer:"Mới"};
    expect(mergeFAQ([old],[changed,shipping],false)).toMatchObject({added:1,skipped:1,items:[old,shipping]});
    expect(mergeFAQ([old],[changed],true)).toMatchObject({updated:1,items:[{...changed,enabled:false}]});
    expect(mergeFAQ([old],[{...shipping,aliases:price.question}],true).skipped).toBe(1);
  });
  it("respects codes and disabled entries", () => {
    const sku = { ...price, question: "Giá 1101S bao nhiêu?", aliases: "" };
    expect(findFAQ([sku], "giá 1101")).toBeUndefined();
    expect(findFAQ([sku], "giá bao nhiêu", "1101S")).toBe(sku);
    expect(findFAQ([{ ...price, enabled: false }], price.question)).toBeUndefined();
    expect(findFAQ([price], "giá 1101S")).toBeUndefined();
  });
  it("rejects duplicates across aliases", () => {
    expect(
      validateGuide({ ...defaultGuide, items: [price, { ...shipping, aliases: "gia cam bao nhieu" }] }),
    ).toContain("trùng");
  });
  it("handles opt-outs", () => {
    expect(contactPreference("thôi, mình chỉ tham khảo")).toBe("declined");
    expect(contactPreference("đừng gọi lại nhé")).toBe("declined");
    expect(contactPreference("gọi lại giúp em")).toBe("requested");
  });
  it("imports only complete rows, with aliases", async () => {
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet("FAQ");
    sheet.addRow(["Câu hỏi", "Câu trả lời", "Cách hỏi khác"]);
    sheet.addRow([price.question, price.answer, price.aliases]);
    expect((await parseFAQFile(await book.xlsx.writeBuffer())).items).toEqual([price]);
    sheet.addRow([shipping.question]);
    expect((await parseFAQFile(await book.xlsx.writeBuffer())).error).toContain("Dòng 3");
  });
});
