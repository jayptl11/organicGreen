import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin-forms";
import { adminSession } from "@/lib/auth";
import { localDemo, supabaseConnection } from "@/lib/config";

export const metadata: Metadata = { title: "Đăng nhập quản trị", robots: { index: false, follow: false } };

export default async function LoginPage() {
  if (await adminSession()) redirect("/quan-tri/san-pham");
  const configured = localDemo() || Boolean(supabaseConnection());
  return <div className="wrap page">
    <section className="detail-panel login-panel">
      <p className="kicker">Quản trị Organic Green</p>
      <h1>Đăng nhập</h1>
      <p className="dim">Dùng tài khoản quản trị đã được cấp.</p>
      {configured ? <LoginForm /> : <p className="form-message error-message">Dịch vụ đăng nhập chưa được cấu hình.</p>}
      {localDemo() && <p className="source-note">Tài khoản kiểm thử được in khi chạy npm run demo.</p>}
    </section>
  </div>;
}
