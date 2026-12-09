import ExcelJS from "exceljs";
import { validateZip } from "../scripts/validate-zip.cjs";
import { excelColumns, sheetName } from "./excel-columns";
import { animals, categories, dupeKey, type ProductInput } from "./catalog";
import { codeKey, parseProduct } from "./validation";

const legacyHeaders = new Map([["Mã danh mục", excelColumns.category], ["Mã vật nuôi", excelColumns.animal]]);
const optionLabel = (value: string) => dupeKey(value).replace(/\s*\/\s*/g, "/");
const categoryCodes = new Map(Object.entries(categories).map(([code, category]) => [optionLabel(category.name), code]));
const animalCodes = new Map(Object.entries(animals).map(([code, label]) => [optionLabel(label), code]));

export async function readProducts(buffer: ArrayBuffer) {
  await validateZip(Buffer.from(buffer));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.getWorksheet(sheetName);
  const errors: string[] = [];
  const products: { row: number; product: ProductInput }[] = [];
  if (!sheet) return { products, errors: ["Tệp phải có trang tính “Sản phẩm”. Dùng mẫu Excel trên trang nhập."] };
  if (sheet.actualRowCount > 501) return { products, errors: ["Mỗi lần nhập tối đa 500 dòng sản phẩm."] };
  const fields = Object.entries(excelColumns) as [keyof ProductInput, string][];
  const header = sheet.getRow(1);
  const columns = new Map<string, number>();
  header.eachCell((cell, column) => {
    const text = cell.text.trim();
    const label = legacyHeaders.get(text) ?? text;
    if (fields.some(([, name]) => name === label) && columns.has(label)) errors.push("Dòng 1 · Trùng cột “" + label + "”.");
    columns.set(label, column);
  });
  for (const key of ["code", "name", "category"] as const) {
    if (!columns.has(excelColumns[key])) errors.push("Dòng 1 · Thiếu cột “" + excelColumns[key] + "”.");
  }
  if (errors.length) return { products, errors };
  const firstRow = new Map<string, number>();
  sheet.eachRow((row, index) => {
    if (index === 1) return;
    const raw = {} as Record<keyof ProductInput, string>;
    for (const [key, title] of fields) {
      const column = columns.get(title);
      const cell = column ? row.getCell(column) : null;
      if (cell?.formula) errors.push("Dòng " + index + " · Cột “" + title + "” cần giá trị thay cho công thức.");
      raw[key] = cell?.text.trim() ?? "";
    }
    if (!Object.values(raw).some(Boolean)) return;
    raw.category = categoryCodes.get(optionLabel(raw.category)) ?? raw.category;
    raw.animal = animalCodes.get(optionLabel(raw.animal)) ?? raw.animal;
    const { product, issues } = parseProduct(raw);
    const code = codeKey(raw.code);
    const previous = firstRow.get(code);
    if (code && previous) issues.push("Mã trùng với dòng " + previous + ".");
    else if (code) firstRow.set(code, index);
    if (issues.length) errors.push("Dòng " + index + " · " + issues.join(" "));
    else products.push({ row: index, product });
  });
  if (!products.length && !errors.length) errors.push("Chưa có dòng sản phẩm để nhập.");
  return { products, errors };
}
