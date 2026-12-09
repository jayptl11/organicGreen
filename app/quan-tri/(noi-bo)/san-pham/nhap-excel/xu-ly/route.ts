import { createHash } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { adminSession } from "@/lib/auth";
import { importProductMatches, importProducts } from "@/lib/data";
import { publicProductTag } from "@/lib/public-product-cache";
import { readProducts } from "@/lib/excel";
import type { ImportResult, PreviewRow } from "@/lib/excel-columns";

function result(body: ImportResult, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!await adminSession()) return result({ error: "Phiên quản trị đã hết hạn. Đăng nhập lại để tiếp tục." }, 401);
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return result({ error: "Yêu cầu không hợp lệ." }, 403);
  if (Number(request.headers.get("content-length")) > 2 * 1024 * 1024 + 16384) return result({ error: "Tệp Excel tối đa 2 MB." }, 413);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return result({ error: "Không đọc được tệp gửi lên." }, 400);
  }
  const file = form.get("file");
  const phase = form.get("phase");
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".xlsx") || !file.size || file.size > 2 * 1024 * 1024) {
    return result({ error: "Chọn tệp .xlsx có dung lượng tối đa 2 MB." }, 400);
  }
  if (phase !== "preview" && phase !== "apply") return result({ error: "Yêu cầu không hợp lệ." }, 400);
  const buffer = await file.arrayBuffer();
  const checksum = createHash("sha256").update(new Uint8Array(buffer)).digest("hex");
  if (phase === "apply" && form.get("checksum") !== checksum) {
    return result({ error: "Tệp đã thay đổi. Vui lòng xem trước lại." }, 409);
  }
  let checked: Awaited<ReturnType<typeof readProducts>>;
  try {
    checked = await readProducts(buffer);
  } catch {
    return result({ error: "Không đọc được tệp .xlsx. Kiểm tra tệp hoặc dùng mẫu Excel." }, 400);
  }
  if (checked.errors.length) return result({ errors: checked.errors }, 422);
  try {
    const products = await importProductMatches(checked.products.map(({ product }) => product.code));
    const deletedCodes = new Set(products.filter(({ deleted_at }) => deleted_at).map(({ code }) => code));
    const archivedRows = checked.products.filter(({ product }) => deletedCodes.has(product.code));
    if (archivedRows.length) return result({ errors: archivedRows.map(({ row, product }) =>
      `Dòng ${row}. Mã ${product.code} đã được gỡ khỏi danh mục trước đây. Dùng mã khác để nhập sản phẩm mới.`) }, 409);
    if (phase === "apply") {
      const imported = await importProducts(checked.products.map(({ product }) => product));
      revalidateTag(publicProductTag, { expire: 0 });
      revalidatePath("/quan-tri/san-pham");
      revalidatePath("/");
      revalidatePath("/san-pham");
      revalidatePath("/san-pham/[slug]", "page");
      revalidatePath("/sitemap.xml");
      return result({ imported });
    }
    const existing = new Set(products.map(({ code }) => code));
    const rows: PreviewRow[] = checked.products.map(({ row, product }) => ({
      row, code: product.code, name: product.name, change: existing.has(product.code) ? "update" : "new",
    }));
    return result({ rows, checksum });
  } catch {
    return result({ error: "Chưa xác nhận được kết quả nhập. Kiểm tra danh sách sản phẩm trước khi thử lại." }, 500);
  }
}
