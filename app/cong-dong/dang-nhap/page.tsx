import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PartnerLoginForm } from "@/components/community-forms";
import { PartnerAccessLayout } from "@/components/public";
import { partnerSession } from "@/lib/community-auth";
import { localDemo, supabaseConnection } from "@/lib/config";
import { partnerRegistrationAvailable } from "@/lib/partner-applications";

export const metadata: Metadata = { title: "Đăng nhập đối tác", robots: { index: false, follow: false } };

export default async function PartnerLoginPage() {
  if (await partnerSession()) redirect("/cong-dong/bai-cua-toi");
  return <PartnerAccessLayout title="Đăng nhập đối tác" description="Dùng tài khoản đã kích hoạt từ thư mời của Organic Green.">
      {localDemo() || supabaseConnection() ? <PartnerLoginForm /> : <p className="form-message error-message">Dịch vụ đăng nhập chưa được cấu hình.</p>}
      {partnerRegistrationAvailable() && <div className="partner-access-links">
        <span>Chưa có tài khoản?</span>
        <Link className="button outline" href="/cong-dong/dang-ky">Đăng ký đối tác</Link>
      </div>}
      <Link className="inline-link error-return" href="/cong-dong">← Quay lại Cộng đồng</Link>
  </PartnerAccessLayout>;
}
