import type { Metadata } from "next";
import { logout } from "@/app/actions";
import { AdminShell } from "@/components/admin-nav";
import { readAdminCounts } from "@/lib/admin-dashboard";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdmin();
  const counts = await readAdminCounts().catch(() => undefined);
  return <AdminShell email={session.email} demo={session.demo} counts={counts} logoutAction={logout}>
    {children}
  </AdminShell>;
}
