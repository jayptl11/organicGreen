"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useAdminUnsavedChanges } from "./admin-navigation";
import { Eye, EyeOff } from "lucide-react";
import {
  changeAdminPasswordAction, completeAdminResetAction, login, publishAllDraftProductsAction,
  requestAdminResetAction, saveLeadEmailRecipientAction, saveProductAction, updateLeadAction,
} from "@/app/actions";
import { animals, categories, leadStatuses, productCodeRuleHint, productStatuses, type Category, type Lead, type LeadStatus, type Product, type ProductImage, type ProductImageView, type ProductStatus } from "@/lib/catalog";
import { normalizeProductImageView, productImageLimit, productImageMaxBytes, productImages, productImagesMaxUpload, productImageViews, supportsPackagingViews } from "@/lib/packaging";
import { formatImageBytes, prepareProductImage } from "@/lib/product-image-upload";
import { applySplitSlotMerge, planSplitSlotMerge, type SplitMergeSlot } from "@/lib/product-sheet-split";
import { formatProductDetails, parseProductDetails, productDetailLabels, type ProductDetailFields } from "@/lib/product-details";
import { ActionFeedback } from "./action-feedback";
import { ProductImageDisplay } from "./product-packaging";
import { loadSheetSource, ProductSheetSplitterDialog, type LoadedSheetSource } from "./product-sheet-splitter";

function AdminPasswordInput({
  label, name, autoComplete, minLength, maxLength = 256, value, onChange,
}: {
  label: string; name: string; autoComplete: string; minLength?: number; maxLength?: number;
  value?: string; onChange?: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  return <label className="field">
    {label}
    <span className="password-input-wrap">
      <input
        name={name}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        required
        minLength={minLength}
        maxLength={maxLength}
        {...(value !== undefined ? { value, onChange: (event) => onChange?.(event.target.value) } : {})}
      />
      <button type="button" className="password-toggle" onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={visible}>
        {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
      </button>
    </span>
  </label>;
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(login, {});
  const [email, setEmail] = useState("");
  return <form className="form" action={action}>
    {next && <input type="hidden" name="next" value={next} />}
    <label className="field">Email<input name="email" type="email" autoComplete="username" required maxLength={254}
      value={email} onChange={(event) => setEmail(event.target.value)} /></label>
    <AdminPasswordInput label="Mật khẩu" name="password" autoComplete="current-password" />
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
    <AdminPasswordInput label="Mật khẩu mới" name="password" autoComplete="new-password" minLength={10} maxLength={72} />
    <AdminPasswordInput label="Xác nhận mật khẩu mới" name="confirm_password" autoComplete="new-password" minLength={10} maxLength={72} />
    <ActionFeedback result={state} />
    <button className="button" disabled={pending}>{pending ? "Đang cập nhật…" : "Đặt mật khẩu mới"}</button>
  </form>;
}

export function AdminChangePasswordForm() {
  const [state, action, pending] = useActionState(changeAdminPasswordAction, {});
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  useEffect(() => {
    if (state.success) {
      setCurrent("");
      setNext("");
      setConfirm("");
    }
  }, [state]);
  return <form className="form" action={action}>
    <AdminPasswordInput label="Mật khẩu hiện tại" name="current_password" autoComplete="current-password" value={current} onChange={setCurrent} />
    <AdminPasswordInput label="Mật khẩu mới (tối thiểu 10 ký tự)" name="new_password" autoComplete="new-password" minLength={10} maxLength={72} value={next} onChange={setNext} />
    <AdminPasswordInput label="Xác nhận mật khẩu mới" name="confirm_password" autoComplete="new-password" minLength={10} maxLength={72} value={confirm} onChange={setConfirm} />
    <ActionFeedback result={state} />
    <button className="button" disabled={pending}>{pending ? "Đang cập nhật…" : "Đổi mật khẩu"}</button>
  </form>;
}

type ImageSlot = SplitMergeSlot;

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

export function ProductForm({ product, listHref }: { product?: Product; listHref?: string }) {
  const isEdit = Boolean(product);
  const [state, action, pending] = useActionState(saveProductAction, {});
  const [originals] = useState(() => productImages(product));
  const initialCategory = (product?.category || "thuc-an") as Category;
  const [slots, setSlots] = useState<ImageSlot[]>(() => Array.from({ length: Math.max(originals.length, 2) }, (_, index) => ({
    id: index,
    previous: index < originals.length ? index : null,
    view: normalizeProductImageView(initialCategory, originals[index]?.view ?? "photo"),
    file: null,
    processing: false,
    error: "",
  })));
  const nextSlot = useRef(Math.max(originals.length, 2));
  const slotJobs = useRef(new Map<number, number>());
  const nextJob = useRef(1);
  const sheetInputRef = useRef<HTMLInputElement>(null);
  const sheetLoadJob = useRef(0);
  const [sheetSource, setSheetSource] = useState<LoadedSheetSource | null>(null);
  const sheetSourceRef = useRef<LoadedSheetSource | null>(null);
  sheetSourceRef.current = sheetSource;
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [exportingSheet, setExportingSheet] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [imagesOpen, setImagesOpen] = useState(!product);
  const [submitIntent, setSubmitIntent] = useState<ProductStatus | null>(null);
  const [values, setValues] = useState({
    code: product?.code || "",
    name: product?.name || "",
    category: initialCategory,
    animal: product?.animal || "",
    stage: product?.stage || "",
    group_name: product?.group_name || "",
    featured_rank: product?.featured_rank?.toString() ?? "",
    status: (product?.status || "draft") as ProductStatus,
    summary: product?.summary || "",
  });
  const [initialDetails] = useState(() => parseProductDetails(product?.details, product?.category).fields);
  const [detailFields, setDetailFields] = useState<ProductDetailFields>(initialDetails);
  const [dirty, setDirty] = useState(false);
  const detailLabels = productDetailLabels(values.category);
  const canUsePackagingViews = supportsPackagingViews(values.category);
  const unchangedDetails = values.category === product?.category &&
    Object.keys(initialDetails).every((key) => detailFields[key as keyof ProductDetailFields] === initialDetails[key as keyof ProductDetailFields]);
  const serializedDetails = unchangedDetails ? product?.details ?? "" : formatProductDetails(detailFields, values.category);
  const detailsTooLong = serializedDetails.length > 8000;
  const processingImages = slots.some((slot) => slot.processing) || loadingSheet || exportingSheet;
  const hasSlotError = slots.some((slot) => Boolean(slot.error));
  const selectedImageCount = slots.filter((slot) => slot.file || slot.previous !== null).length;
  const splitSlotPlan = planSplitSlotMerge(slots);
  useAdminUnsavedChanges(dirty || pending || processingImages || sheetSource !== null);

  useEffect(() => {
    const jobs = slotJobs.current;
    return () => {
      jobs.clear();
      sheetLoadJob.current++;
      sheetSourceRef.current?.close();
    };
  }, []);

  const change = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setDirty(true);
    setValues((current) => ({ ...current, [name]: value, ...(name === "animal" && !value ? { stage: "" } : {}) }));
    if (name === "category" && !supportsPackagingViews(value as Category)) {
      sheetLoadJob.current++;
      setLoadingSheet(false);
      setExportingSheet(false);
      setSheetError("");
      setSheetSource((previous) => {
        previous?.close();
        return null;
      });
      setSlots((current) => current.map((slot) => slot.view === "photo" ? slot : { ...slot, view: "photo" }));
    }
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
  const hasServerImageError = Boolean(state.error && /ảnh/i.test(state.error));
  const saveDisabled = pending || processingImages || sheetSource !== null || hasSlotError || !!imageError || detailsTooLong;

  useEffect(() => {
    if (state.error) {
      setDirty(true);
      setSubmitIntent(null);
    }
  }, [state]);

  useEffect(() => {
    if (imageError || hasSlotError || hasServerImageError || sheetError) setImagesOpen(true);
  }, [imageError, hasSlotError, hasServerImageError, sheetError]);

  async function handleSheetFilePick(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const picked = input.files?.[0] ?? null;
    input.value = "";
    if (!picked || !canUsePackagingViews) return;
    const plan = planSplitSlotMerge(slots);
    if (!plan.ok) {
      setSheetError(plan.error);
      return;
    }
    const jobId = ++sheetLoadJob.current;
    setLoadingSheet(true);
    setSheetError("");
    try {
      const loaded = await loadSheetSource(picked);
      if (sheetLoadJob.current !== jobId) {
        loaded.close();
        return;
      }
      setSheetSource((previous) => {
        previous?.close();
        return loaded;
      });
    } catch (error) {
      if (sheetLoadJob.current !== jobId) return;
      setSheetError(error instanceof Error && error.message ? error.message : "Không đọc được ảnh thiết kế hai mặt. Vui lòng thử ảnh khác.");
    } finally {
      if (sheetLoadJob.current === jobId) setLoadingSheet(false);
    }
  }

  function handleCancelSplit() {
    setExportingSheet(false);
    setSheetSource((previous) => {
      previous?.close();
      return null;
    });
  }

  function handleApplySplit(files: { front: File; back: File }) {
    const plan = planSplitSlotMerge(slots);
    if (!plan.ok) {
      setSheetError(plan.error);
      return false;
    }
    for (const id of plan.replacedSlotIds) {
      slotJobs.current.set(id, nextJob.current++);
    }
    setSlots((current) => {
      const latest = planSplitSlotMerge(current);
      if (!latest.ok) return current;
      return applySplitSlotMerge(current, latest, files, () => nextSlot.current++);
    });
    setDirty(true);
    setSheetError("");
    setExportingSheet(false);
    setSheetSource((previous) => {
      previous?.close();
      return null;
    });
    return true;
  }

  async function handleSlotFileChange(slotId: number, event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const picked = input.files?.[0] ?? null;
    if (!picked) {
      slotJobs.current.set(slotId, nextJob.current++);
      setSlots((current) => current.map((entry) => entry.id === slotId ? { ...entry, processing: false } : entry));
      return;
    }
    const jobId = nextJob.current++;
    slotJobs.current.set(slotId, jobId);
    setSlots((current) => current.map((entry) => entry.id === slotId ? { ...entry, processing: true, error: "" } : entry));
    try {
      const prepared = await prepareProductImage(picked);
      if (slotJobs.current.get(slotId) !== jobId) return;
      setDirty(true);
      setSlots((current) => current.map((entry) => entry.id === slotId
        ? { ...entry, file: prepared.file, processing: false, error: "" }
        : entry));
    } catch (error) {
      if (slotJobs.current.get(slotId) !== jobId) return;
      input.value = "";
      const message = error instanceof Error && error.message
        ? error.message
        : "Ảnh bị lỗi hoặc không nén được. Ảnh trước đó vẫn được giữ nguyên.";
      setSlots((current) => current.map((entry) => entry.id === slotId
        ? { ...entry, processing: false, error: message }
        : entry));
    }
  }

  function submit(form: FormData) {
    if (processingImages || sheetSource !== null || hasSlotError || imageError || detailsTooLong) return;
    setDirty(false);
    if (!isEdit) {
      const intent = form.get("save_status");
      const targetStatus: ProductStatus = intent === "published" ? "published" : "draft";
      setSubmitIntent(targetStatus);
      form.set("status", targetStatus);
      form.delete("save_status");
    }
    form.set("details", serializedDetails);
    const selected = slots.filter((slot) => slot.file || slot.previous !== null);
    form.set("image_slots", JSON.stringify(selected.map(({ previous, view }) => ({
      previous,
      view: normalizeProductImageView(values.category, view),
    }))));
    selected.forEach(({ file }, index) => { if (file) form.set(`product_image_${index}`, file); });
    action(form);
  }

  return <>
  <form className="form admin-form admin-product-form" action={submit}>
    {product && <><input type="hidden" name="id" value={product.id} /><input type="hidden" name="updated_at" value={product.updated_at} /></>}
    {listHref && <input type="hidden" name="ve" value={listHref} />}
    <div className="fields-grid">
      <label className="field">Mã sản phẩm<input name="code" value={values.code} onChange={change} readOnly={!!product} required maxLength={40} />
        {product
          ? <small>Mã sản phẩm được cố định để giữ nguyên đường dẫn trên website.</small>
          : <small>{productCodeRuleHint}</small>}
      </label>
      {product ? <label className="field">Trạng thái<select name="status" value={values.status} onChange={change}>
        {Object.entries(productStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select><small>Hiện tại trên hệ thống: <strong>{productStatuses[product.status]}</strong>.</small></label>
        : <div className="field">
          <span>Trạng thái mặc định</span>
          <div className="admin-product-status-note">
            <span className="admin-status-badge admin-status-draft">
              <span className="admin-status-dot" aria-hidden="true" />
              {productStatuses.draft}
            </span>
          </div>
          <small>Dùng “Lưu nháp” để kiểm tra trước, hoặc “Lưu và công khai” để đăng ngay lên website.</small>
          <input type="hidden" name="status" value="draft" />
        </div>}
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
      {values.category === "thuc-an" && values.animal ? <label className="field">
        Sản phẩm nổi bật trên Trang chủ
        <input type="number" name="featured_rank" min={1} max={999} step={1} value={values.featured_rank}
          onChange={change} placeholder="Thứ tự ưu tiên" />
        <small>Số nhỏ được ưu tiên trước trong nhóm vật nuôi, tối đa 3 sản phẩm. Để trống để chọn tự động.</small>
      </label> : <input type="hidden" name="featured_rank" value="" />}
    </div>
    <label className="field">Mô tả ngắn<textarea name="summary" rows={2} value={values.summary} onChange={change} maxLength={600} /></label>
    <input type="hidden" name="details" value={serializedDetails} />
    <details className="admin-form-section">
    <summary>Thông tin chi tiết {detailsTooLong && <small className="error-message">Vượt giới hạn</small>}</summary>
    <fieldset className="product-details-editor" aria-label="Thông tin chi tiết sản phẩm" disabled={pending}>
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
    </details>
    <details className="admin-form-section" open={imagesOpen} onToggle={(event) => setImagesOpen(event.currentTarget.open)}>
    <summary>Ảnh sản phẩm <small>{processingImages ? "Đang xử lý ảnh…" : imageError || hasSlotError || sheetError ? "Cần kiểm tra ảnh" : `${selectedImageCount} ảnh`}</small></summary>
    <fieldset className="product-images-editor" aria-label="Ảnh sản phẩm" disabled={pending}>
      <p className="dim">Tải từng ảnh vào từng ô. Ảnh đầu tiên có nội dung là ảnh đại diện trong danh mục.</p>
      <p className="dim">Nhận ảnh PNG, JPEG hoặc WebP gốc tối đa 20 MB (chưa hỗ trợ trực tiếp PSD, CDR, HEIC). Ảnh lớn sẽ tự thu gọn về WebP (tối đa 480 KB/ảnh, tổng tối đa 3 MB cho 6 ảnh) và giữ nền trong suốt.</p>
      <p className="dim">
        {canUsePackagingViews
          ? "Ảnh chụp thật hoặc ảnh đã dựng bao sẵn dùng “Ảnh thường”. Chỉ chọn “Mặt trước bao” / “Mặt sau bao” cho file thiết kế nhãn phẳng một mặt."
          : "Danh mục này dùng “Ảnh thường” để giữ đúng hình dáng và màu sắc gốc của sản phẩm."}
      </p>
      {canUsePackagingViews && <div className="product-sheet-split-bar">
        <input
          ref={sheetInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="Chọn ảnh thiết kế hai mặt bao"
          className="skip-visual"
          tabIndex={-1}
          onChange={(event) => { void handleSheetFilePick(event); }}
        />
        <button
          type="button"
          className="button outline"
          disabled={pending || loadingSheet || exportingSheet}
          onClick={() => {
            if (!splitSlotPlan.ok) {
              setSheetError(splitSlotPlan.error);
              return;
            }
            setSheetError("");
            sheetInputRef.current?.click();
          }}
        >
          {loadingSheet ? "Đang mở ảnh hai mặt…" : "Tách ảnh hai mặt bao"}
        </button>
        <small className="dim">Dùng khi bạn có 1 file thiết kế gồm cả mặt trước và mặt sau nằm cùng nhau.</small>
        {sheetError && <div className="product-sheet-split-error">
          <p className="form-message error-message" role="alert">{sheetError}</p>
          <button type="button" className="link-button" onClick={() => setSheetError("")}>Đóng thông báo</button>
        </div>}
      </div>}
      <div className="product-image-slots">
        {slots.map((slot, index) => {
          const effectiveView = normalizeProductImageView(values.category, slot.view);
          return <section className="product-image-slot" key={slot.id}>
            <div className="product-image-slot-heading">
              <strong>Ảnh {index + 1}</strong>
              {coverId === slot.id && <span>Ảnh đại diện</span>}
            </div>
            <ImageSlotPreview file={slot.file} previous={slot.previous === null ? undefined : originals[slot.previous]} view={effectiveView} code={values.code} />
            <label className="field">Tải ảnh {index + 1}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => {
                void handleSlotFileChange(slot.id, event);
              }} />
            </label>
            {slot.processing && <small className="product-image-slot-status" role="status">Đang xử lý ảnh…</small>}
            {!slot.processing && slot.file && <small>{slot.file.name} ({formatImageBytes(slot.file.size)})</small>}
            {slot.error && <div className="product-image-slot-error">
              <p className="form-message error-message" role="alert">{slot.error}</p>
              <button type="button" className="link-button" onClick={() => {
                setSlots((current) => current.map((entry) => entry.id === slot.id ? { ...entry, error: "" } : entry));
              }}>
                {slot.file || slot.previous !== null ? "Giữ ảnh đang có" : "Bỏ qua ảnh lỗi"}
              </button>
            </div>}
            {canUsePackagingViews ? <label className="field">Hiển thị ảnh {index + 1}
              <select value={effectiveView} onChange={(event) => {
                const view = event.currentTarget.value as ProductImageView;
                setDirty(true);
                setSlots((current) => current.map((entry) => entry.id === slot.id ? { ...entry, view } : entry));
              }}>
                {Object.entries(productImageViews).map(([view, label]) => <option key={view} value={view}>{label}</option>)}
              </select>
              <small>Ảnh chụp thật/ảnh dựng bao sẵn dùng “Ảnh thường”; thiết kế nhãn phẳng một mặt mới chọn “Mặt trước” hoặc “Mặt sau”.</small>
            </label> : <small className="dim">Hiển thị: Ảnh thường</small>}
            <div className="product-image-slot-actions">
              {(slot.file || slot.previous !== null) && coverId !== slot.id &&
                <button type="button" className="link-button" onClick={() => {
                  setDirty(true);
                  setSlots((current) => {
                    const target = current.find(({ id }) => id === slot.id);
                    return target ? [target, ...current.filter(({ id }) => id !== slot.id)] : current;
                  });
                }}>Đặt làm ảnh đại diện</button>}
              <button type="button" className="link-button" onClick={() => {
                if ((slot.file || slot.previous !== null || slot.processing) && !window.confirm(`Gỡ Ảnh ${index + 1} khỏi sản phẩm?`)) return;
                slotJobs.current.delete(slot.id);
                setSheetError("");
                setDirty(true);
                setSlots((current) => current.filter(({ id }) => id !== slot.id));
              }}>Gỡ ô ảnh {index + 1}</button>
            </div>
          </section>;
        })}
      </div>
      {slots.length < productImageLimit && <button type="button" className="button outline product-image-add" onClick={() => {
        const id = nextSlot.current++;
        setDirty(true);
        setSlots((current) => [...current, { id, previous: null, view: "photo", file: null, processing: false, error: "" }]);
      }}>Thêm ảnh</button>}
      {imageError && <p className="form-message error-message" role="alert">{imageError}</p>}
    </fieldset>
    </details>
    <div className="admin-product-save">
      <ActionFeedback result={state} />
      {processingImages && <p className="dim admin-product-save-status" role="status">Đang xử lý ảnh…</p>}
      {!processingImages && hasSlotError && !state.error && <p className="form-message error-message" role="alert">Cần xử lý ảnh bị lỗi trước khi lưu.</p>}
      {isEdit ? <>
        <span className={`admin-status-badge admin-status-${values.status}`}>
          <span className="admin-status-dot" aria-hidden="true" />
          {productStatuses[values.status]}
        </span>
        <button type="submit" className="button" disabled={saveDisabled}>{pending ? "Đang lưu…" : "Lưu thay đổi"}</button>
      </> : <div className="admin-product-save-actions">
        <button type="submit" name="save_status" value="draft" className="button outline" disabled={saveDisabled}
          onClick={() => setSubmitIntent("draft")}>
          {pending && submitIntent !== "published" ? "Đang lưu nháp…" : "Lưu nháp"}
        </button>
        <button type="submit" name="save_status" value="published" className="button" disabled={saveDisabled}
          onClick={() => setSubmitIntent("published")}>
          {pending && submitIntent === "published" ? "Đang lưu và công khai…" : "Lưu và công khai"}
        </button>
      </div>}
    </div>
  </form>
  {sheetSource && canUsePackagingViews && (
    <ProductSheetSplitterDialog
      source={sheetSource}
      slotPlan={splitSlotPlan}
      onCancel={handleCancelSplit}
      onApply={handleApplySplit}
      onBusyChange={setExportingSheet}
    />
  )}
  </>;
}

export function PublishAllDraftsButton({ count }: { count: number }) {
  const [state, action, pending] = useActionState(publishAllDraftProductsAction, {});
  if (count <= 0) return null;
  return <form action={action} className="inline-action-form">
    <button type="submit" className="button outline" disabled={pending}
      onClick={(event) => {
        if (!window.confirm(`Bật công khai toàn bộ ${count} sản phẩm đang ở trạng thái Nháp lên website?`)) event.preventDefault();
      }}>
      {pending ? "Đang xuất bản…" : `Công khai ${count} bản nháp`}
    </button>
    <ActionFeedback result={state} />
  </form>;
}

export function LeadStatusForm({ lead }: { lead: Pick<Lead, "id" | "status" | "notes"> }) {
  const [state, action, pending] = useActionState(updateLeadAction, {});
  const [status, setStatus] = useState(lead.status);
  const [notes, setNotes] = useState(lead.notes || "");
  useAdminUnsavedChanges(pending || status !== lead.status || notes !== (lead.notes || ""));
  return <form className="form" action={action}>
    <input type="hidden" name="id" value={lead.id} />
    <label className="field">Trạng thái xử lý<select name="status" value={status} onChange={(event) => setStatus(event.target.value as LeadStatus)}>
      {Object.entries(leadStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>
    <label className="field">Ghi chú chăm sóc nội bộ
      <textarea name="notes" rows={4} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)}
        placeholder="Ví dụ: Đã gọi tư vấn, khách nuôi 200 heo, hẹn gọi lại cuối tuần…" />
      <small>{notes.length}/1.000 ký tự · Chỉ hiển thị trong trang quản trị.</small>
    </label>
    <ActionFeedback result={state} success="Đã lưu trạng thái và ghi chú." />
    <button className="button" disabled={pending}>{pending ? "Đang lưu…" : "Lưu cập nhật"}</button>
  </form>;
}

export function LeadEmailSettingsForm({ recipient, configured, demo }: { recipient: string; configured: boolean; demo: boolean }) {
  const [entry, setEntry] = useState(recipient);
  const [result, action, pending] = useActionState(saveLeadEmailRecipientAction, {});
  useAdminUnsavedChanges(pending || entry.trim() !== recipient);
  return <form className="form" action={action}>
    <label className="field">Email nhận thông báo
      <input name="recipient" type="email" maxLength={254} value={entry}
        onChange={event => setEntry(event.currentTarget.value)} disabled={pending} />
      <small>Mỗi yêu cầu tư vấn mới sẽ báo về địa chỉ này. Để trống để tắt email.</small>
    </label>
    {demo ? <p className="dim">Bản demo lưu địa chỉ để kiểm thử giao diện.</p> :
      !configured && <p className="form-message warning-message">Kênh gửi email chưa được cấu hình trên máy chủ.</p>}
    <ActionFeedback result={result} />
    <div className="product-actions">
      <button className="button" disabled={pending || entry.trim() === recipient}>{pending ? "Đang lưu…" : "Lưu email"}</button>
    </div>
  </form>;
}

export function QuickLeadStatusForm({ lead }: { lead: Pick<Lead, "id" | "status"> }) {
  const [state, action, pending] = useActionState(updateLeadAction, {});
  const [status, setStatus] = useState(lead.status);
  const formRef = useRef<HTMLFormElement>(null);
  return <form ref={formRef} className="quick-status-form" action={action}>
    <input type="hidden" name="id" value={lead.id} />
    <select name="status" value={status} disabled={pending} aria-label="Đổi nhanh trạng thái yêu cầu"
      onChange={(event) => {
        setStatus(event.target.value as LeadStatus);
        formRef.current?.requestSubmit();
      }}>
      {Object.entries(leadStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
    {state.error && <span className="form-message error-message" role="alert">{state.error}</span>}
  </form>;
}

export function LeadNotesEditor({ lead }: { lead: Pick<Lead, "id" | "notes"> }) {
  const [state, action, pending] = useActionState(updateLeadAction, {});
  const saved = lead.notes ?? "";
  const [notes, setNotes] = useState(saved);
  const dirty = notes.trim() !== saved;
  useAdminUnsavedChanges(pending || dirty);
  return <details className="lead-notes-editor">
    <summary>{saved ? "Sửa ghi chú" : "Thêm ghi chú"}</summary>
    <form className="form" action={action}>
      <input type="hidden" name="id" value={lead.id} />
      <label className="field">Ghi chú nội bộ
        <textarea name="notes" rows={3} maxLength={1000} value={notes} readOnly={pending}
          onChange={event => setNotes(event.target.value)} placeholder="Ví dụ: Hẹn gọi lại khách chiều thứ Sáu" />
      </label>
      <ActionFeedback result={dirty && state.success ? {} : state} success="Đã lưu ghi chú." />
      <button className="button outline" disabled={pending || !dirty}>{pending ? "Đang lưu…" : "Lưu ghi chú"}</button>
    </form>
  </details>;
}
