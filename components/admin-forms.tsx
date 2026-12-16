"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { changeAdminPasswordAction, completeAdminResetAction, login, requestAdminResetAction, saveProductAction, updateLeadAction } from "@/app/actions";
import { animals, categories, leadStatuses, productStatuses, type Category, type Lead, type LeadStatus, type Product, type ProductImage, type ProductImageView } from "@/lib/catalog";
import { productImageLimit, productImageMaxBytes, productImages, productImagesMaxUpload, productImageViews } from "@/lib/packaging";
import { formatProductDetails, parseProductDetails, productDetailLabels, type ProductDetailFields } from "@/lib/product-details";
import { ActionFeedback } from "./action-feedback";
import { ProductImageDisplay } from "./product-packaging";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(login, {});
  const [email, setEmail] = useState("");
  return <form className="form" action={action}>
    {next && <input type="hidden" name="next" value={next} />}
    <label className="field">Email<input name="email" type="email" autoComplete="username" required maxLength={254}
      value={email} onChange={(event) => setEmail(event.target.value)} /></label>
    <label className="field">Mật khẩu<input name="password" type="password" autoComplete="current-password" required maxLength={256} /></label>
    <ActionFeedback result={state} />
    <button className="button" disabled={pending}>{pending ? "Đang đăng nhập…" : "Đăng nhập"}</button>
  </form>;
}

export function AdminForgotPasswordForm() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [state, action, pending] = useActionState(requestAdminResetAction, {});
  if (!open) {
    return <p className="source-note">
      <button type="button" className="link-button" onClick={() => setOpen(true)}>Quên mật khẩu?</button>
    </p>;
  }
  return <form className="form" action={action} style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
    <p className="dim">Nhập email quản trị để nhận liên kết đặt lại mật khẩu.</p>
    <label className="field">Email quản trị<input name="email" type="email" autoComplete="email" required maxLength={254}
      value={email} onChange={(event) => setEmail(event.target.value)} /></label>
    <ActionFeedback result={state} />
    <div className="product-actions">
      <button className="button outline" disabled={pending}>{pending ? "Đang gửi…" : "Gửi liên kết đặt lại"}</button>
      <button type="button" className="link-button" onClick={() => setOpen(false)}>Đóng</button>
    </div>
  </form>;
}

export function AdminResetPasswordForm() {
  const [state, action, pending] = useActionState(completeAdminResetAction, {});
  const [token, setToken] = useState<string | null | undefined>();
  const read = useRef(false);
  useEffect(() => {
    if (read.current) return;
    read.current = true;
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const searchParams = new URLSearchParams(window.location.search);
    const hashToken = hashParams.get("token_hash") || searchParams.get("token_hash");
    const type = hashParams.get("type") || searchParams.get("type");
    setToken(hashToken && (!type || type === "recovery") ? hashToken : null);
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
  }, []);
  if (token === undefined) return <p className="dim">Đang kiểm tra liên kết…</p>;
  if (!token) return <p className="form-message error-message" role="alert">Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu lại từ trang đăng nhập.</p>;
  return <form className="form" action={action}>
    <input type="hidden" name="token" value={token} />
    <label className="field">Mật khẩu mới<input name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={72} /></label>
    <label className="field">Xác nhận mật khẩu mới<input name="confirm_password" type="password" autoComplete="new-password" required minLength={10} maxLength={72} /></label>
    <ActionFeedback result={state} />
    <button className="button" disabled={pending}>{pending ? "Đang cập nhật…" : "Đặt mật khẩu mới"}</button>
  </form>;
}

export function AdminChangePasswordForm() {
  const [state, action, pending] = useActionState(changeAdminPasswordAction, {});
  return <form className="form" action={action}>
    <label className="field">Mật khẩu hiện tại<input name="current_password" type="password" autoComplete="current-password" required maxLength={256} /></label>
    <label className="field">Mật khẩu mới (tối thiểu 10 ký tự)<input name="new_password" type="password" autoComplete="new-password" required minLength={10} maxLength={72} /></label>
    <label className="field">Xác nhận mật khẩu mới<input name="confirm_password" type="password" autoComplete="new-password" required minLength={10} maxLength={72} /></label>
    <ActionFeedback result={state} />
    <button className="button" disabled={pending}>{pending ? "Đang cập nhật…" : "Đổi mật khẩu"}</button>
  </form>;
}

type ImageSlot = { id: number; previous: number | null; view: ProductImageView; file: File | null };

function ImageSlotPreview({ file, previous, view, code }: { file: File | null; previous?: ProductImage; view: ProductImageView; code: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const preview = file ? (url ? { url, view } : null) : (previous ? { ...previous, view } : null);
  return <div className="product-image-preview">
    {preview ? <ProductImageDisplay image={preview} code={code} /> : <span className="dim">Chưa chọn ảnh</span>}
  </div>;
}

export function ProductForm({ product }: { product?: Product }) {
  const [state, action, pending] = useActionState(saveProductAction, {});
  const [originals] = useState(() => productImages(product));
  const [slots, setSlots] = useState<ImageSlot[]>(() => Array.from({ length: Math.max(originals.length, 2) }, (_, index) => ({
    id: index, previous: index < originals.length ? index : null, view: originals[index]?.view ?? "photo", file: null,
  })));
  const nextSlot = useRef(Math.max(originals.length, 2));
  const [values, setValues] = useState({
    code: product?.code || "",
    name: product?.name || "",
    category: (product?.category || "thuc-an") as Category,
    animal: product?.animal || "",
    stage: product?.stage || "",
    group_name: product?.group_name || "",
    status: product?.status || "draft",
    summary: product?.summary || "",
  });
  const [initialDetails] = useState(() => parseProductDetails(product?.details, product?.category).fields);
  const [detailFields, setDetailFields] = useState<ProductDetailFields>(initialDetails);
  const [dirty, setDirty] = useState(false);
  const detailLabels = productDetailLabels(values.category);
  const unchangedDetails = values.category === product?.category &&
    Object.keys(initialDetails).every((key) => detailFields[key as keyof ProductDetailFields] === initialDetails[key as keyof ProductDetailFields]);
  const serializedDetails = unchangedDetails ? product?.details ?? "" : formatProductDetails(detailFields, values.category);
  const detailsTooLong = serializedDetails.length > 8000;
  useEffect(() => {
    if (!dirty || pending) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, pending]);
  const change = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setDirty(true);
    setValues((current) => ({ ...current, [name]: value, ...(name === "animal" && !value ? { stage: "" } : {}) }));
  };
  const changeDetail = (key: keyof ProductDetailFields) => (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const { value } = e.target;
    setDirty(true);
    setDetailFields((current) => ({ ...current, [key]: value }));
  };
  const coverId = slots.find((slot) => slot.file || slot.previous !== null)?.id;
  const volume = slots.reduce((bytes, slot) => bytes + (slot.file?.size ?? 0), 0);
  const oversized = slots.findIndex((slot) => (slot.file?.size ?? 0) > productImageMaxBytes);
  const imageError = oversized >= 0 ? `Ảnh ${oversized + 1} tối đa 2 MB.` :
    volume > productImagesMaxUpload ? "Tổng dung lượng ảnh mới mỗi lần lưu tối đa 3 MB." : "";

  function submit(form: FormData) {
    if (imageError || detailsTooLong) return;
    setDirty(false);
    form.set("details", serializedDetails);
    const selected = slots.filter((slot) => slot.file || slot.previous !== null);
    form.set("image_slots", JSON.stringify(selected.map(({ previous, view }) => ({ previous, view }))));
    selected.forEach(({ file }, index) => { if (file) form.set(`product_image_${index}`, file); });
    action(form);
  }

  return <form className="form admin-form" action={submit}>
    {product && <><input type="hidden" name="id" value={product.id} /><input type="hidden" name="updated_at" value={product.updated_at} /></>}
    <div className="fields-grid">
      <label className="field">Mã sản phẩm<input name="code" value={values.code} onChange={change} readOnly={!!product} required maxLength={40} /></label>
      <label className="field">Trạng thái<select name="status" value={values.status} onChange={change}>
        {Object.entries(productStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
    </div>
    <label className="field">Tên sản phẩm<input name="name" value={values.name} onChange={change} required maxLength={160} /></label>
    <div className="fields-grid">
      <label className="field">Danh mục<select name="category" value={values.category} onChange={change}>
        {Object.entries(categories).map(([key, item]) => <option key={key} value={key}>{item.name}</option>)}
      </select></label>
      <label className="field">Nhóm sản phẩm<input name="group_name" value={values.group_name} onChange={change} maxLength={80} /></label>
      <label className="field">Vật nuôi<select name="animal" value={values.animal} onChange={change}>
        <option value="">Không áp dụng</option>
        {Object.entries(animals).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="field">Giai đoạn nuôi<input name="stage" value={values.stage} onChange={change} disabled={!values.animal} maxLength={80} /></label>
    </div>
    <label className="field">Mô tả ngắn<textarea name="summary" rows={2} value={values.summary} onChange={change} maxLength={600} /></label>
    <input type="hidden" name="details" value={serializedDetails} />
    <fieldset className="product-details-editor" disabled={pending}>
      <legend>Thông tin sản phẩm</legend>
      <p className="dim">Mỗi mục có nội dung sẽ tự hiển thị thành một khối rõ ràng trên trang sản phẩm. Mục để trống sẽ tự ẩn.</p>
      <label className="field">Giới thiệu chung / Đối tượng dùng
        <textarea rows={2} value={detailFields.overview} onChange={changeDetail("overview")} maxLength={2000}
          placeholder="Ví dụ: 102A dùng cho đàn lợn siêu nạc trong giai đoạn nuôi từ 30 kg đến lúc xuất bán." />
      </label>
      <div className="fields-grid">
        <label className="field">{detailLabels.nutrition}
          <textarea rows={3} value={detailFields.nutrition} onChange={changeDetail("nutrition")} maxLength={1500}
            placeholder="Ví dụ: Protein thô tối thiểu 14%, năng lượng trao đổi tối thiểu 3270 kcal/kg, độ ẩm tối đa 14%." />
        </label>
        <label className="field">{detailLabels.ingredients}
          <textarea rows={3} value={detailFields.ingredients} onChange={changeDetail("ingredients")} maxLength={1500}
            placeholder="Ví dụ: Ngô, khô đậu, ngô đùn, đậu tương lên men, dầu thực vật, khoáng, premix, vitamin và axit amin." />
        </label>
        <label className="field">{detailLabels.usage}
          <textarea rows={3} value={detailFields.usage} onChange={changeDetail("usage")} maxLength={1500}
            placeholder="Ví dụ: Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha trộn thêm. Luôn có nước sạch cho vật nuôi." />
        </label>
        <label className="field">{detailLabels.storage}
          <textarea rows={3} value={detailFields.storage} onChange={changeDetail("storage")} maxLength={1500}
            placeholder="Ví dụ: Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì." />
        </label>
      </div>
      <label className="field">Thông tin bổ sung (không bắt buộc)
        <textarea rows={2} value={detailFields.extra} onChange={changeDetail("extra")} maxLength={2000}
          placeholder="Ghi chú thêm nếu có (quy cách đóng bao, lưu ý riêng…)." />
      </label>
      {detailsTooLong && <p className="form-message error-message" role="alert">Tổng nội dung chi tiết tối đa 8.000 ký tự (hiện tại {serializedDetails.length}).</p>}
    </fieldset>
    <fieldset className="product-images-editor" disabled={pending}>
      <legend>Ảnh sản phẩm</legend>
      <p className="dim">Tải từng mặt bao hoặc từng góc chụp vào một ô. Ảnh đầu tiên có nội dung là ảnh đại diện trong danh mục.</p>
      <p className="dim">Tối đa 6 ảnh PNG, JPEG hoặc WebP. Mỗi ảnh tối đa 2 MB, tổng ảnh mới mỗi lần lưu tối đa 3 MB.</p>
      <div className="product-image-slots">
        {slots.map((slot, index) => <section className="product-image-slot" key={slot.id}>
          <div className="product-image-slot-heading">
            <strong>Ảnh {index + 1}</strong>
            {coverId === slot.id && <span>Ảnh đại diện</span>}
          </div>
          <ImageSlotPreview file={slot.file} previous={slot.previous === null ? undefined : originals[slot.previous]} view={slot.view} code={values.code} />
          <label className="field">Tải ảnh {index + 1}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => {
              const file = event.currentTarget.files?.[0] ?? null;
              setSlots((current) => current.map((entry) => entry.id === slot.id ? { ...entry, file } : entry));
            }} />
          </label>
          {slot.file && <small>{slot.file.name}</small>}
          <label className="field">Hiển thị ảnh {index + 1}
            <select value={slot.view} onChange={(event) => {
              const view = event.currentTarget.value as ProductImageView;
              setSlots((current) => current.map((entry) => entry.id === slot.id ? { ...entry, view } : entry));
            }}>
              {Object.entries(productImageViews).map(([view, label]) => <option key={view} value={view}>{label}</option>)}
            </select>
          </label>
          <div className="product-image-slot-actions">
            {(slot.file || slot.previous !== null) && coverId !== slot.id &&
              <button type="button" className="link-button" onClick={() => setSlots((current) => [slot, ...current.filter(({ id }) => id !== slot.id)])}>Đặt làm ảnh đại diện</button>}
            <button type="button" className="link-button" onClick={() => setSlots((current) => current.filter(({ id }) => id !== slot.id))}>Gỡ ô ảnh {index + 1}</button>
          </div>
        </section>)}
      </div>
      {slots.length < productImageLimit && <button type="button" className="button outline product-image-add" onClick={() => {
        const id = nextSlot.current++;
        setSlots((current) => [...current, { id, previous: null, view: "photo", file: null }]);
      }}>Thêm ảnh</button>}
      {imageError && <p className="form-message error-message" role="alert">{imageError}</p>}
    </fieldset>
    <ActionFeedback result={state} />
    <button className="button" disabled={pending || !!imageError || detailsTooLong}>{pending ? "Đang lưu…" : "Lưu sản phẩm"}</button>
  </form>;
}

export function LeadStatusForm({ lead }: { lead: Pick<Lead, "id" | "status"> }) {
  const [state, action, pending] = useActionState(updateLeadAction, {});
  const [status, setStatus] = useState(lead.status);
  return <form className="form" action={action}>
    <input type="hidden" name="id" value={lead.id} />
    <label className="field">Trạng thái xử lý<select name="status" value={status} onChange={(event) => setStatus(event.target.value as LeadStatus)}>
      {Object.entries(leadStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>
    <ActionFeedback result={state} success="Đã cập nhật trạng thái." />
    <button className="button" disabled={pending}>{pending ? "Đang lưu…" : "Lưu trạng thái"}</button>
  </form>;
}
