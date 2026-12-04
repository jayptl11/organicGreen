import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/actions";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdmin();
  return <div className="wrap page admin">
    <div className="admin-bar">
      <p><strong>Quản trị Organic Green</strong> <span className="dim">{session.email}</span></p>
      <nav className="filters" aria-label="Điều hướng quản trị">
        <Link className="chip" href="/quan-tri/noi-dung">Nội dung website</Link>
        <Link className="chip" href="/quan-tri/san-pham">Sản phẩm</Link>
        <Link className="chip" href="/quan-tri/yeu-cau">Yêu cầu tư vấn</Link>
        <Link className="chip" href="/quan-tri/doi-tac">Đối tác</Link>
        <Link className="chip" href="/quan-tri/kiem-duyet">Kiểm duyệt</Link>
        <form action={logout}><button className="chip" type="submit">Đăng xuất</button></form>
      </nav>
    </div>
    {session.demo && <p className="demo-note">Môi trường nghiệm thu cục bộ. Chỉ dùng thông tin giả.</p>}
    {children}
  </div>;
}
