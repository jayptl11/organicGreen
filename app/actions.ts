"use server";
import { headers } from "next/headers";
import { background,track } from "@/lib/chat-insights";
import { chatHistoryOwner, readChatSession } from "@/lib/chat-history-data";

import { productSaveReturnUrl } from "@/lib/admin-list-links";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { changeAdminPassword, completeAdminPasswordReset, requestAdminPasswordReset, requireAdmin, safeAdminNext, signInAdmin, signOutAdmin } from "@/lib/auth";
import { leadStatuses, productStatuses, labelFor, type LeadStatus, type ProductImageView, type ProductStatus } from "@/lib/catalog";
import {
  addLead, deleteProduct, productForAdmin, publishAllDraftProducts, publishedProduct,
  saveProduct, updateLead, updateProductStatus, uuid,
} from "@/lib/data";
import { notifyLeadByEmail } from "@/lib/lead-notify";
import { isLeadEmail, saveLeadEmailRecipient } from "@/lib/lead-email-settings";
import { publicProductTag } from "@/lib/public-product-cache";
import { acceptPublicForm } from "@/lib/public-form-limit";
import { field, parseProduct } from "@/lib/validation";
import { registrationPhone } from "@/lib/community-registration";
import { normalizeProductImageView, productImageLimit, productImages, productImagesMaxUpload, productImageViews } from "@/lib/packaging";

export type ActionResult = { error?: string; success?: boolean; message?: string };

export async function requestConsultation(_state: ActionResult, form: FormData): Promise<ActionResult> {
  const fromChat = field(form,"from_chat")==="1";
  const name = field(form, "name") || (fromChat ? "Khách chưa cung cấp tên" : "");
  const phone = registrationPhone(field(form, "phone"));
  const label = field(form, "product_label");
  const area=fromChat?field(form,"area"):"";
  if(area.length>100)return {error:"Khu vực tối đa 100 ký tự."};
  const message = [area && "Khu vực: "+area,field(form,"message")].filter(Boolean).join("\n");
  const slug = field(form, "product_slug");
  const submission = field(form, "submission");
  if (field(form, "company_site") || !uuid.test(submission)) return { error: "Vui lòng tải lại trang và thử lại." };
  if (!name || name.length > 80) return { error: "Nhập họ tên từ 1 đến 80 ký tự." };
  if (!phone) return { error: "Nhập số điện thoại Việt Nam hợp lệ." };
  if (label.length > 220 || message.length > 1000 || slug.length > 160) return { error: "Thông tin vượt quá độ dài cho phép." };
  try {
    if (!await acceptPublicForm("consultation")) return { error: "Bạn đã gửi nhiều yêu cầu. Vui lòng thử lại sau ít phút." };
    const product = slug ? await publishedProduct(slug) : null;
    if (fromChat && slug && !product) return {error:"Sản phẩm không còn hiển thị. Bạn có thể bỏ chọn mã để gửi yêu cầu."};
    const thread = field(form,"chat_session_id");
    const owner = fromChat && uuid.test(thread) ? await chatHistoryOwner(new Request("https://chat.local/", {headers:await headers()})) : null;
    const linked = owner ? await readChatSession(owner,thread).catch(()=>null) : null;
    const leadInput = {
      ...(fromChat && {from_chat:true,chat_session_id:linked?.id ?? null}),
      name, phone, product_id: product?.id || null, product_label: product ? labelFor(product) : label || null,
      message: message || null,
    };
    const created = await addLead(leadInput, submission);
    if (created) {
      const visit=field(form,"visit");
      if(fromChat&&uuid.test(visit))background(()=>track("submit",visit,{codes:product?[product.code]:[]},submission));
      const createdAt = new Date().toISOString();
      after(async () => { await notifyLeadByEmail(leadInput, createdAt); });
    }
    return { success: true };
  } catch {
    return { error: "Chưa lưu được yêu cầu. Vui lòng thử lại sau." };
  }
}

export async function saveLeadEmailRecipientAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const entry = form.get("recipient");
  if (typeof entry !== "string") return { error: "Nhập địa chỉ email hoặc để trống để tắt thông báo." };
  const recipient = entry.trim();
  if (recipient && !isLeadEmail(recipient)) return { error: "Nhập địa chỉ email hợp lệ." };
  try {
    await saveLeadEmailRecipient(recipient || null);
    revalidatePath("/quan-tri/yeu-cau");
    return { success: true, message: recipient ? "Đã lưu email nhận thông báo." : "Đã tắt thông báo email." };
  } catch {
    return { error: "Chưa lưu được email nhận thông báo. Vui lòng thử lại." };
  }
}

export async function login(_state: ActionResult, form: FormData): Promise<ActionResult> {
  const email = field(form, "email").toLowerCase();
  const password = form.get("password");
  const next = safeAdminNext(field(form, "next")) || "/quan-tri";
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
  redirect(next);
}

export async function requestAdminResetAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  const email = field(form, "email").toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Nhập địa chỉ email quản trị hợp lệ." };
  }
  try {
    if (!await acceptPublicForm("admin-reset")) {
      return { error: "Bạn đã yêu cầu nhiều lần. Vui lòng thử lại sau ít phút." };
    }
    const result = await requestAdminPasswordReset(email);
    if (result.demo) {
      return { message: "Môi trường thử cục bộ dùng mật khẩu in trong cửa sổ chạy npm run demo." };
    }
    return {
      success: true,
      message: "Nếu email này có quyền quản trị, liên kết đặt lại mật khẩu đã được gửi vào hộp thư.",
    };
  } catch {
    return { error: "Chưa gửi được email đặt lại mật khẩu. Vui lòng thử lại sau hoặc liên hệ người phụ trách website." };
  }
}

export async function completeAdminResetAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  const token = field(form, "token");
  const password = form.get("password");
  const confirm = form.get("confirm_password");
  if (!token || token.length > 256) return { error: "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn." };
  if (typeof password !== "string" || password.length < 10 || Buffer.byteLength(password) > 72) {
    return { error: "Mật khẩu mới cần từ 10 đến 72 ký tự." };
  }
  if (password !== confirm) return { error: "Mật khẩu xác nhận chưa khớp." };
  try {
    const ok = await completeAdminPasswordReset(token, password);
    if (!ok) return { error: "Liên kết đặt lại mật khẩu đã hết hạn hoặc tài khoản không có quyền quản trị." };
  } catch {
    return { error: "Chưa cập nhật được mật khẩu. Vui lòng yêu cầu liên kết mới." };
  }
  redirect("/quan-tri");
}

export async function changeAdminPasswordAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  const current = form.get("current_password");
  const next = form.get("new_password");
  const confirm = form.get("confirm_password");
  if (typeof current !== "string" || !current || current.length > 256) {
    return { error: "Nhập mật khẩu hiện tại." };
  }
  if (typeof next !== "string" || next.length < 10 || Buffer.byteLength(next) > 72) {
    return { error: "Mật khẩu mới cần từ 10 đến 72 ký tự." };
  }
  if (next !== confirm) return { error: "Mật khẩu xác nhận chưa khớp." };
  if (next === current) return { error: "Mật khẩu mới cần khác mật khẩu hiện tại." };
  try {
    const ok = await changeAdminPassword(current, next);
    if (!ok) return { error: "Mật khẩu hiện tại chưa đúng." };
    return { success: true, message: "Đã cập nhật mật khẩu quản trị." };
  } catch (error) {
    if (error instanceof Error && error.message === "DEMO_ACCOUNT") {
      return { error: "Tài khoản kiểm thử cục bộ không hỗ trợ đổi mật khẩu tại đây." };
    }
    return { error: "Chưa đổi được mật khẩu. Vui lòng thử lại." };
  }
}

export async function logout() {
  await signOutAdmin();
  redirect("/quan-tri/dang-nhap?phien=dang-xuat");
}

export async function saveProductAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const id = field(form, "id");
  const status = field(form, "status");
  if (!Object.hasOwn(productStatuses, status)) return { error: "Chọn trạng thái hợp lệ." };
  if (id && !uuid.test(id)) return { error: "Không tìm thấy sản phẩm." };
  const existing = id ? await productForAdmin(id) : null;
  if (id && !existing) return { error: "Không tìm thấy sản phẩm." };
  if (existing?.deleted_at) return { error: "Sản phẩm này đã được gỡ khỏi danh mục." };
  if (existing && existing.updated_at !== field(form, "updated_at")) {
    return { error: "Ảnh hoặc thông tin đã thay đổi. Tải lại trang trước khi lưu." };
  }
  const { product, issues } = parseProduct({
    code: existing?.code ?? field(form, "code"), name: field(form, "name"), category: field(form, "category"),
    animal: field(form, "animal"), stage: field(form, "stage"), group_name: field(form, "group_name"),
    summary: field(form, "summary"), details: field(form, "details"),
  });
  if (issues.length) return { error: issues.join(" ") };
  const priority = field(form, "featured_rank");
  if (priority && (!/^[1-9]\d{0,2}$/.test(priority) || product.category !== "thuc-an" || !product.animal)) {
    return { error: "Chọn vật nuôi và nhập thứ tự nổi bật từ 1 đến 999." };
  }
  const featured = priority ? { featured_rank: Number(priority) } :
    existing?.featured_rank && form.has("featured_rank") ? { featured_rank: null } : {};
  try {
    const previous = productImages(existing);
    const slots: unknown = JSON.parse(field(form, "image_slots") || "null");
    if (!Array.isArray(slots) || slots.length > productImageLimit) return { error: "Chọn tối đa 6 ảnh sản phẩm." };
    const pictures = slots.map((slot, index) => {
      if (!slot || typeof slot !== "object" || typeof slot.view !== "string" || !Object.hasOwn(productImageViews, slot.view) ||
        (slot.previous !== null && (!Number.isInteger(slot.previous) || !previous[slot.previous]))) {
        throw new Error("Ảnh sản phẩm không hợp lệ. Tải lại trang rồi thử lại.");
      }
      const upload = form.get(`product_image_${index}`);
      return {
        previous: slot.previous === null ? null : previous[slot.previous],
        view: normalizeProductImageView(product.category, slot.view as ProductImageView),
        file: upload instanceof File && upload.size > 0 ? upload : null,
      };
    });
    if (pictures.reduce((bytes, picture) => bytes + (picture.file?.size ?? 0), 0) > productImagesMaxUpload) {
      return { error: "Tổng dung lượng ảnh mới mỗi lần lưu tối đa 3 MB." };
    }
    await saveProduct({ ...product, ...featured }, status as ProductStatus, existing, pictures);
  } catch (error) {
    const detail = error as { code?: string; message?: string };
    if (detail.message?.includes("featured_rank")) return { error: "Cần cập nhật cơ sở dữ liệu để lưu thứ tự nổi bật." };
    if (detail.code === "23505" || detail.message?.includes("UNIQUE constraint failed")) {
      return { error: "Mã sản phẩm đã tồn tại." };
    }
    return { error: detail.message?.startsWith("Ảnh") || detail.message?.startsWith("Chọn ảnh")
      ? detail.message : "Chưa lưu được sản phẩm. Vui lòng thử lại." };
  }
  updateTag(publicProductTag);
  revalidatePath("/quan-tri");
  revalidatePath("/quan-tri/san-pham");
  revalidatePath("/");
  revalidatePath("/san-pham");
  revalidatePath("/san-pham/[slug]", "page");
  revalidatePath("/sitemap.xml");
  redirect(productSaveReturnUrl(field(form, "ve"), status as ProductStatus, product.code));
}

export async function toggleProductStatusAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const id = field(form, "id");
  const status = field(form, "status");
  const updatedAt = field(form, "updated_at");
  if (!uuid.test(id) || !Object.hasOwn(productStatuses, status) || !Number.isFinite(Date.parse(updatedAt))) {
    return { error: "Thông tin sản phẩm không hợp lệ. Tải lại danh sách và thử lại." };
  }
  try {
    if (!await updateProductStatus(id, status as ProductStatus, updatedAt)) {
      return { error: "Sản phẩm đã thay đổi. Tải lại danh sách và thử lại." };
    }
  } catch {
    return { error: "Chưa cập nhật được trạng thái sản phẩm." };
  }
  updateTag(publicProductTag);
  revalidatePath("/quan-tri");
  revalidatePath("/quan-tri/san-pham");
  revalidatePath("/");
  revalidatePath("/san-pham");
  revalidatePath("/san-pham/[slug]", "page");
  revalidatePath("/sitemap.xml");
  return { success: true, message: status === "published" ? "Đã bật công khai sản phẩm." : "Đã ẩn sản phẩm." };
}

export async function publishAllDraftProductsAction(_state: ActionResult): Promise<ActionResult> {
  await requireAdmin();
  try {
    const count = await publishAllDraftProducts();
    if (count > 0) {
      updateTag(publicProductTag);
      revalidatePath("/quan-tri");
      revalidatePath("/quan-tri/san-pham");
      revalidatePath("/");
      revalidatePath("/san-pham");
      revalidatePath("/san-pham/[slug]", "page");
      revalidatePath("/sitemap.xml");
    }
    return { success: true, message: count > 0 ? `Đã bật công khai ${count} sản phẩm nháp.` : "Không còn sản phẩm nháp nào." };
  } catch {
    return { error: "Chưa xuất bản được danh sách nháp. Vui lòng thử lại." };
  }
}

export async function deleteProductAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const id = field(form, "id");
  const updatedAt = field(form, "updated_at");
  if (!uuid.test(id) || !Number.isFinite(Date.parse(updatedAt))) {
    return { error: "Không tìm thấy sản phẩm. Tải lại danh sách và thử lại." };
  }
  try {
    if (!await deleteProduct(id, updatedAt)) {
      return { error: "Sản phẩm đã thay đổi. Tải lại danh sách và thử lại." };
    }
  } catch {
    return { error: "Chưa xóa được sản phẩm. Vui lòng thử lại." };
  }

  updateTag(publicProductTag);
  revalidatePath("/quan-tri");
  revalidatePath("/quan-tri/san-pham");
  revalidatePath("/");
  revalidatePath("/san-pham");
  revalidatePath("/san-pham/[slug]", "page");
  revalidatePath("/sitemap.xml");
  const query = new URLSearchParams();
  for (const name of ["danhmuc", "trangthai", "q", "trang"]) {
    const value = field(form, name).slice(0, 160);
    if (value) query.set(name, value);
  }
  query.set("thao-tac", "da-xoa");
  redirect(`/quan-tri/san-pham?${query}`);
}

export async function updateLeadAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const id = field(form, "id");
  const status = form.has("status") ? field(form, "status") : undefined;
  const notes = form.has("notes") ? field(form, "notes") : undefined;
  if (!uuid.test(id) || (status !== undefined && !Object.hasOwn(leadStatuses, status)) ||
      (status === undefined && notes === undefined)) return { error: "Yêu cầu hoặc nội dung cập nhật không hợp lệ." };
  if (notes !== undefined && notes.length > 1000) return { error: "Ghi chú nội bộ tối đa 1.000 ký tự." };
  try {
    await updateLead(id, status as LeadStatus | undefined, notes);
    if (status) revalidatePath("/quan-tri");
    revalidatePath("/quan-tri/yeu-cau");
    revalidatePath(`/quan-tri/yeu-cau/${id}`);
    return { success: true };
  } catch {
    return { error: "Chưa lưu được cập nhật. Vui lòng thử lại." };
  }
}
