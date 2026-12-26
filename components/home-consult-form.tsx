"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { requestConsultation } from "@/app/actions";
import { ActionFeedback } from "./action-feedback";
import { registrationPhonePattern } from "@/lib/community-registration";

export function HomeConsultForm({
  submission,
  demo,
  buttonLabel,
}: {
  submission: string;
  demo: boolean;
  buttonLabel?: string;
}) {
  const [result, action, pending] = useActionState(requestConsultation, {});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [productLabel, setProductLabel] = useState("");
  const [message, setMessage] = useState("");

  if (result.success) {
    return (
      <div className="og-df-form-success" role="status">
        <CheckCircle2 size={34} className="og-df-form-success-icon" aria-hidden="true" />
        <strong>Đã nhận yêu cầu tư vấn của bạn!</strong>
        <p>
          {demo
            ? "Yêu cầu đã được lưu vào trang quản trị bản nghiệm thu cục bộ."
            : "Nam Thành sẽ liên hệ lại theo số điện thoại bạn đã gửi."}
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="og-df-consult-form">
      <input type="hidden" name="product_slug" value="" />
      <input type="hidden" name="submission" value={submission} />
      <div className="trap" aria-hidden="true">
        <label>
          Website công ty
          <input name="company_site" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="og-df-consult-grid">
        <label className="og-df-input-wrap">
          <span className="og-home-visually-hidden">Họ và tên</span>
          <input
            name="name"
            autoComplete="name"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Họ và tên *"
          />
        </label>
        <label className="og-df-input-wrap">
          <span className="og-home-visually-hidden">Số điện thoại</span>
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            maxLength={25}
            pattern={registrationPhonePattern}
            title="Nhập số điện thoại Việt Nam hợp lệ"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Số điện thoại *"
          />
        </label>
      </div>

      <label className="og-df-input-wrap">
        <span className="og-home-visually-hidden">Vật nuôi hoặc mã sản phẩm</span>
        <input
          name="product_label"
          maxLength={220}
          value={productLabel}
          onChange={(e) => setProductLabel(e.target.value)}
          placeholder="Vật nuôi hoặc mã sản phẩm (VD: Heo 1101S, Gà WIN54)"
        />
      </label>

      <label className="og-df-input-wrap">
        <span className="og-home-visually-hidden">Quy mô đàn hoặc ghi chú thêm</span>
        <textarea
          name="message"
          rows={3}
          maxLength={1000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Quy mô đàn hoặc nội dung cần tư vấn (không bắt buộc)"
        />
      </label>

      <ActionFeedback result={result} />

      <button
        type="submit"
        className="button og-df-pill og-df-pill-primary og-df-consult-submit og-df-reveal-icon"
        disabled={pending}
      >
        <span>{pending ? "Đang gửi yêu cầu…" : buttonLabel || "Nhận tư vấn"}</span>
        <ChevronRight size={18} className="og-df-btn-icon" aria-hidden="true" />
      </button>
    </form>
  );
}
