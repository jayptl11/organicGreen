import type { Metadata } from "next";
import { AdminChangePasswordForm } from "@/components/admin-forms";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Tài khoản quản trị" };

export default async function AdminAccountPage() {
  const session = await requireAdmin();
  return <section className="admin-panel ai-settings-panel">
    <h1>Tài khoản quản trị</h1>
    <p className="dim">Đang đăng nhập bằng: <strong>{session.email}</strong></p>
    {session.demo
      ? <p className="source-note">Tài khoản kiểm thử cục bộ dùng mật khẩu được in khi chạy <code>npm run demo</code>.</p>
      : <AdminChangePasswordForm />}
  </section>;
}
