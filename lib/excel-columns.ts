export const sheetName = "Sản phẩm";
export const excelColumns = {
  code: "Mã sản phẩm",
  name: "Tên sản phẩm",
  category: "Mã danh mục",
  animal: "Mã vật nuôi",
  stage: "Giai đoạn nuôi",
  group_name: "Nhóm sản phẩm",
  summary: "Mô tả ngắn",
  details: "Chi tiết",
} as const;

export type PreviewRow = { row: number; code: string; name: string; change: "new" | "update" };
export type ImportResult = { error?: string; errors?: string[]; rows?: PreviewRow[]; checksum?: string; imported?: number };
