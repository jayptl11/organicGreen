import type { Metadata } from "next";
import { logout } from "@/app/actions";
import { AdminNav } from "@/components/admin-nav";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdmin();
  return <div className="wrap page admin">
    <div className="admin-bar">
      <p><strong>Quản trị Organic Green</strong> <span className="dim">{session.email}</span></p>
      <AdminNav>
        <form action={logout}><button className="chip" type="submit">Đăng xuất</button></form>
      </AdminNav>
    </div>
    {session.demo && <p className="demo-note">Môi trường nghiệm thu cục bộ. Chỉ dùng thông tin giả.</p>}
    {children}
  </div>;
}
