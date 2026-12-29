import ExcelJS from "exceljs";
import { requireAdmin } from "@/lib/auth";
import { readAISettings } from "@/lib/ai-store";
export async function GET() {
  await requireAdmin();
  const config = await readAISettings();
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Hỏi đáp");
  sheet.columns = ["Câu hỏi", "Câu trả lời", "Cách hỏi khác", "Nhóm", "Trạng thái"].map((header, i) => ({
    header,
    width: [48, 80, 55, 22, 18][i],
  }));
  sheet.getRow(1).font = { bold: true };
  for (const row of config?.chat_guide?.items ?? [])
    sheet.addRow([row.question, row.answer, row.aliases, row.category || "Khác", row.enabled ? "Bật" : "Tắt"]);
  sheet.eachRow((row) => {
    row.alignment = { wrapText: true, vertical: "top" };
  });
  return new Response(new Uint8Array(await book.xlsx.writeBuffer()), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": "attachment; filename=hoi-dap.xlsx",
      "Cache-Control": "private, no-store",
    },
  });
}
