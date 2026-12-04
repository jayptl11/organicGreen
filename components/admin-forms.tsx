"use client";

import { useActionState, useState } from "react";
import { login, saveProductAction, updateLeadAction } from "@/app/actions";
import { animals, categories, leadStatuses, productStatuses, type Lead, type LeadStatus, type Product } from "@/lib/catalog";
import { ActionFeedback } from "./action-feedback";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, {});
  return <form className="form" action={action}>
    <label className="field">Email<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
    <label className="field">Mật khẩu<input name="password" type="password" autoComplete="current-password" required maxLength={256} /></label>
    <ActionFeedback result={state} />
    <button className="button" disabled={pending}>{pending ? "Đang đăng nhập…" : "Đăng nhập"}</button>
  </form>;
}

export function ProductForm({ product }: { product?: Product }) {
  const [state, action, pending] = useActionState(saveProductAction, {});
  const [values, setValues] = useState({
    code: product?.code || "",
    name: product?.name || "",
    category: product?.category || "thuc-an",
    animal: product?.animal || "",
    stage: product?.stage || "",
    group_name: product?.group_name || "",
    status: product?.status || "draft",
    summary: product?.summary || "",
    details: product?.details || "",
  });
  const change = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setValues((current) => ({ ...current, [name]: value, ...(name === "animal" && !value ? { stage: "" } : {}) }));
  };
  return <form className="form admin-form" action={action}>
    {product && <input type="hidden" name="id" value={product.id} />}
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
    <label className="field">Thông tin chi tiết<textarea name="details" rows={6} value={values.details} onChange={change} maxLength={8000}
      placeholder="Thành phần, quy cách, thông số, tính năng hoặc yêu cầu triển khai." /></label>
    {product?.image_url && <div className="image-edit">
      <img src={product.image_url} width={65} height={80} alt={"Ảnh hiện tại của " + product.code} />
      <label><input type="checkbox" name="clear_image" /> Gỡ ảnh hiện tại</label>
    </div>}
    <label className="field">Ảnh sản phẩm<input type="file" name="image" accept="image/png,image/jpeg,image/webp" />
      <small>PNG, JPEG hoặc WebP. Tối đa 2 MB.</small>
    </label>
    <ActionFeedback result={state} />
    <button className="button" disabled={pending}>{pending ? "Đang lưu…" : "Lưu sản phẩm"}</button>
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
