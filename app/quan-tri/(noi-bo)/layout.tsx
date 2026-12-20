import type { Metadata } from "next";
import { logout } from "@/app/actions";
import { AdminShell } from "@/components/admin-nav";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdmin();
  return <AdminShell key={session.userId} email={session.email} demo={session.demo} logoutAction={logout}>
    {children}
  </AdminShell>;
}
