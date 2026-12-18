import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PartnerForgotPasswordForm, PartnerLoginForm } from "@/components/community-forms";
import { PartnerAccessLayout } from "@/components/public";
import { param, type Query } from "@/lib/catalog";
import { safePartnerNext } from "@/lib/community";
import { partnerSession } from "@/lib/community-auth";
import { localDemo, supabaseConnection } from "@/lib/config";
import { partnerRegistrationAvailable } from "@/lib/partner-applications";

export const metadata: Metadata = { title: "Đăng nhập đối tác", robots: { index: false, follow: false } };

export default async function PartnerLoginPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const next = safePartnerNext(param(query, "next"));
  const expired = param(query, "het-phien") === "1";
  if (await partnerSession()) redirect(next || "/cong-dong/bai-cua-toi");
  const configured = localDemo() || Boolean(supabaseConnection());
  return <PartnerAccessLayout title="Đăng nhập đối tác" description="Dùng tài khoản đã kích hoạt từ thư mời của Organic Green.">
    {expired && <p className="form-message error-message" role="alert">Phiên đăng nhập đã hết hạn hoặc tài khoản cần đăng nhập lại để tiếp tục.</p>}
    {configured ? <>
      <PartnerLoginForm next={next} />
      <PartnerForgotPasswordForm />
    </> : <p className="form-message error-message">Dịch vụ đăng nhập chưa được cấu hình.</p>}
    {partnerRegistrationAvailable() && <div className="partner-access-links">
      <span>Chưa có tài khoản?</span>
      <Link className="button outline" href="/cong-dong/dang-ky">Đăng ký đối tác</Link>
    </div>}
  </PartnerAccessLayout>;
}
