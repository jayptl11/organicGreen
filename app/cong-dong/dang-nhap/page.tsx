import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PartnerForgotPasswordForm, PartnerLoginForm } from "@/components/community-forms";
import { PartnerAccessLayout } from "@/components/public";
import { param, type Query } from "@/lib/catalog";
import { safePartnerNext } from "@/lib/community";
import { communityMemberSession, communityRegistrationAvailable } from "@/lib/community-auth";
import { localDemo, supabaseConnection } from "@/lib/config";

export const metadata: Metadata = { title: "Đăng nhập Cộng đồng", robots: { index: false, follow: false } };

export default async function PartnerLoginPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const next = safePartnerNext(param(query, "next"));
  const expired = param(query, "het-phien") === "1";
  const member = await communityMemberSession();
  if (member) redirect(next || (member.partner ? "/cong-dong/bai-cua-toi" : "/cong-dong"));
  const configured = localDemo() || Boolean(supabaseConnection());
  return <PartnerAccessLayout title="Đăng nhập Cộng đồng" description="Đăng nhập bằng email và mật khẩu để tham gia Cộng đồng Organic Green.">
    {expired && <p className="form-message error-message" role="alert">Phiên đăng nhập đã hết hạn hoặc tài khoản cần đăng nhập lại để tiếp tục.</p>}
    {configured ? <>
      <PartnerLoginForm next={next} />
      <PartnerForgotPasswordForm />
    </> : <p className="form-message error-message">Dịch vụ đăng nhập chưa được cấu hình.</p>}
    {communityRegistrationAvailable() && <div className="partner-access-links">
      <span>Chưa có tài khoản?</span>
      <Link className="button outline" href={{ pathname: "/cong-dong/dang-ky", query: next ? { next } : {} }}>Đăng ký</Link>
    </div>}
  </PartnerAccessLayout>;
}
