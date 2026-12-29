import "../admin-access.css";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminForgotPasswordForm, LoginForm } from "@/components/admin-forms";
import { adminSession, safeAdminNext } from "@/lib/auth";
import { param, type Query } from "@/lib/catalog";
import { localDemo, supabaseConnection } from "@/lib/config";

export const metadata: Metadata = { title: "Đăng nhập quản trị", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const next = safeAdminNext(param(query, "next"));
  const expired = param(query, "het-phien") === "1";
  if (await adminSession()) redirect(next || "/quan-tri");
  const configured = localDemo() || Boolean(supabaseConnection());
  return <div className="wrap page ops-access">
    <section className="detail-panel login-panel">
      <p className="kicker">Quản trị Organic Green</p>
      <h1>Đăng nhập</h1>
      <p className="dim">Dùng tài khoản quản trị đã được cấp.</p>
      {expired && <p className="form-message error-message" role="alert">Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.</p>}
      {configured ? <>
        <LoginForm next={next} />
        {!localDemo() && <AdminForgotPasswordForm />}
      </> : <p className="form-message error-message">Dịch vụ đăng nhập chưa được cấu hình.</p>}
      {localDemo() && <p className="source-note">Tài khoản kiểm thử được in khi chạy npm run demo.</p>}
    </section>
  </div>;
}
