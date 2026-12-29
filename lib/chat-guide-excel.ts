import ExcelJS from "exceljs";
import { validateZip } from "../scripts/validate-zip.cjs";
import { defaultGuide, keyOf, validateGuide, type FAQ } from "./chat-guide";

export async function parseFAQFile(buffer: ArrayBuffer): Promise<{ error?: string; items?: FAQ[] }> {
  await validateZip(Buffer.from(buffer));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (
    !sheet ||
    sheet.rowCount > 501 ||
    keyOf(sheet.getCell("A1").text) !== "cau hoi" ||
    keyOf(sheet.getCell("B1").text) !== "cau tra loi"
  ) {
    return { error: "Cần hai cột đầu là Câu hỏi và Câu trả lời, tối đa 500 mẫu." };
  }
  const items: FAQ[] = [];
  for (let i = 2; i <= sheet.rowCount; i++) {
    const cells = [1, 2, 3, 4, 5].map((c) => sheet.getRow(i).getCell(c));
    if (cells.some((c) => c.formula)) return { error: "Dòng " + i + " có công thức. Hãy chuyển thành văn bản." };
    const [question, answer, aliases, category, state] = cells.map((c) => c.text.trim());
    if (!question && !answer && !aliases) continue;
    if (!question || !answer) return { error: "Dòng " + i + " thiếu câu hỏi hoặc câu trả lời." };
    if(state && !["bat","tat"].includes(keyOf(state))) return {error:"Dòng "+i+" cần trạng thái Bật hoặc Tắt."};
    items.push({ question, answer, aliases, ...(category && {category}), enabled: keyOf(state)!=="tat" });
  }
  if (!items.length) return { error: "Tệp chưa có câu hỏi." };
  const error = items.map(item=>validateGuide({...defaultGuide,items:[item]})).find(Boolean);
  return error ? { error } : { items };
}
