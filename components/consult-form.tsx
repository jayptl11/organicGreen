"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { requestConsultation } from "@/app/actions";
import { ActionFeedback } from "./action-feedback";
import { registrationPhonePattern } from "@/lib/community-registration";

export function ConsultForm({ product, slug, submission, demo, inDialog = false, initialName = "", initialPhone = "" }: {
  product: string; slug: string; submission: string; demo: boolean; inDialog?: boolean; initialName?: string; initialPhone?: string;
}) {
  const [result, action, pending] = useActionState(requestConsultation, {});
  const [name, setName] = useState(initialName.slice(0, 80));
  const [phone, setPhone] = useState(initialPhone.slice(0, 25));
  const [label, setLabel] = useState(product);
  const [message, setMessage] = useState("");
  const success = useRef<HTMLElement>(null);
  useEffect(() => { if (result.success && inDialog) success.current?.focus(); }, [result.success, inDialog]);
  if (result.success) return <section ref={success} tabIndex={inDialog ? -1 : undefined} className="form-message success-message" role="status">
    <strong>Đã nhận yêu cầu tư vấn.</strong>
    <p>{demo ? "Yêu cầu đã lưu vào trang quản trị của bản nghiệm thu." : "Organic Green sẽ dùng thông tin bạn cung cấp để liên hệ."}</p>
  </section>;
  return <form action={action} className="form">
    {demo && <p className="dim">Dùng thông tin giả để kiểm thử.</p>}
    <input type="hidden" name="product_slug" value={slug} />
    <input type="hidden" name="submission" value={submission} />
    <div className="trap" aria-hidden="true"><label>Website công ty<input name="company_site" tabIndex={-1} autoComplete="off" /></label></div>
    <label className="field">Họ và tên<input name="name" autoComplete="name" required maxLength={80}
      value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên của bạn" /></label>
    <label className="field">Số điện thoại<input name="phone" type="tel" autoComplete="tel" required maxLength={25}
      pattern={registrationPhonePattern} title="Nhập số điện thoại Việt Nam hợp lệ"
      value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Số để liên hệ" /></label>
    <label className="field">{slug ? "Sản phẩm quan tâm" : "Sản phẩm quan tâm (không bắt buộc)"}<input name="product_label" readOnly={Boolean(slug)} maxLength={220}
      value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ví dụ 1101S" /></label>
    {slug && !inDialog && <Link className="inline-link" href="/san-pham">Chọn sản phẩm khác</Link>}
    <label className="field">Lời nhắn (không bắt buộc)<textarea name="message" rows={3} maxLength={1000} value={message}
      onChange={(e) => setMessage(e.target.value)} placeholder="Bạn muốn được tư vấn về điều gì?" /></label>
    <ActionFeedback result={result} />
    <button className="button" disabled={pending}>{pending ? "Đang gửi…" : "Gửi yêu cầu"} <span aria-hidden="true">→</span></button>
  </form>;
}
