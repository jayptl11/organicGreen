import "./admin-workspace.css";
import type { Metadata } from "next";
import { logout } from "@/app/actions";
import { AdminShell } from "@/components/admin-nav";
import { AdminNavigationProvider } from "@/components/admin-navigation";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdmin();
  return <AdminNavigationProvider key={session.userId}>
    <AdminShell email={session.email} demo={session.demo} logoutAction={logout}>{children}</AdminShell>
  </AdminNavigationProvider>;
}
