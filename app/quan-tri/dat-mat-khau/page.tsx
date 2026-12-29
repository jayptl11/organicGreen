import "../admin-access.css";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminResetPasswordForm } from "@/components/admin-forms";

export const metadata: Metadata = { title: "Đặt lại mật khẩu quản trị", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function AdminResetPasswordPage() {
  return <div className="wrap page ops-access">
    <section className="detail-panel login-panel">
      <p className="kicker">Quản trị Organic Green</p>
      <h1>Đặt lại mật khẩu</h1>
      <p className="dim">Nhập mật khẩu mới tối thiểu 10 ký tự cho tài khoản quản trị.</p>
      <AdminResetPasswordForm />
      <p className="source-note"><Link className="inline-link" href="/quan-tri/dang-nhap">← Quay lại đăng nhập quản trị</Link></p>
    </section>
  </div>;
}
