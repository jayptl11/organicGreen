"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin, signInAdmin, signOutAdmin } from "@/lib/auth";
import { leadStatuses, productStatuses, labelFor, type LeadStatus, type ProductStatus } from "@/lib/catalog";
import { addLead, changeLeadStatus, productForAdmin, publishedProduct, saveProduct, uuid } from "@/lib/data";
import { field, parseProduct } from "@/lib/validation";

export type ActionResult = { error?: string; success?: boolean };

export async function requestConsultation(_state: ActionResult, form: FormData): Promise<ActionResult> {
  const name = field(form, "name");
  const phone = field(form, "phone").replace(/[\s().-]/g, "");
  const label = field(form, "product_label");
  const message = field(form, "message");
  const slug = field(form, "product_slug");
  const submission = field(form, "submission");
  if (field(form, "company_site") || !uuid.test(submission)) return { error: "Vui lòng tải lại trang và thử lại." };
  if (!name || name.length > 80) return { error: "Nhập họ tên từ 1 đến 80 ký tự." };
  if (!/^\+?\d{8,15}$/.test(phone)) return { error: "Nhập số điện thoại hợp lệ." };
  if (label.length > 220 || message.length > 1000 || slug.length > 160) return { error: "Thông tin vượt quá độ dài cho phép." };
  try {
    const product = slug ? await publishedProduct(slug) : null;
    await addLead({
      name, phone, product_id: product?.id || null, product_label: product ? labelFor(product) : label || null,
      message: message || null,
    }, submission);
    return { success: true };
  } catch {
    return { error: "Chưa lưu được yêu cầu. Vui lòng thử lại sau." };
  }
}

export async function login(_state: ActionResult, form: FormData): Promise<ActionResult> {
  const email = field(form, "email").toLowerCase();
  const password = form.get("password");
  if (!email || email.length > 254 || typeof password !== "string" || !password || password.length > 256) {
    return { error: "Nhập email và mật khẩu." };
  }
  let signedIn;
  try {
    signedIn = await signInAdmin(email, password);
  } catch {
    return { error: "Chưa kết nối được dịch vụ đăng nhập. Vui lòng thử lại." };
  }
  if (!signedIn) return { error: "Email hoặc mật khẩu chưa đúng, hoặc tài khoản chưa có quyền quản trị." };
  redirect("/quan-tri/san-pham");
}

export async function logout() {
  await signOutAdmin();
  redirect("/quan-tri/dang-nhap");
}

export async function saveProductAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const id = field(form, "id");
  const status = field(form, "status");
  if (!Object.hasOwn(productStatuses, status)) return { error: "Chọn trạng thái hợp lệ." };
  if (id && !uuid.test(id)) return { error: "Không tìm thấy sản phẩm." };
  const existing = id ? await productForAdmin(id) : null;
  if (id && !existing) return { error: "Không tìm thấy sản phẩm." };
  const { product, issues } = parseProduct({
    code: existing?.code ?? field(form, "code"), name: field(form, "name"), category: field(form, "category"),
    animal: field(form, "animal"), stage: field(form, "stage"), group_name: field(form, "group_name"),
    summary: field(form, "summary"), details: field(form, "details"),
  });
  if (issues.length) return { error: issues.join(" ") };
  const image = form.get("image");
  try {
    await saveProduct(product, status as ProductStatus, existing, image instanceof File && image.size ? image : null, form.has("clear_image"));
  } catch (error) {
    const detail = error as { code?: string; message?: string };
    if (detail.code === "23505" || detail.message?.includes("UNIQUE constraint failed")) {
      return { error: "Mã sản phẩm đã tồn tại." };
    }
    return { error: detail.message?.startsWith("Ảnh") || detail.message?.startsWith("Chọn ảnh")
      ? detail.message : "Chưa lưu được sản phẩm. Vui lòng thử lại." };
  }
  redirect("/quan-tri/san-pham?da-luu=1");
}

export async function updateLeadAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const id = field(form, "id");
  const status = field(form, "status");
  if (!uuid.test(id) || !Object.hasOwn(leadStatuses, status)) return { error: "Yêu cầu hoặc trạng thái không hợp lệ." };
  try {
    await changeLeadStatus(id, status as LeadStatus);
    revalidatePath("/quan-tri/yeu-cau");
    return { success: true };
  } catch {
    return { error: "Chưa cập nhật được trạng thái. Vui lòng thử lại." };
  }
}
