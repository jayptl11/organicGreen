import type { Metadata } from "next";
import Link from "next/link";
import { PartnerForgotPasswordForm } from "@/components/community-forms";
import { PartnerAccessLayout } from "@/components/public";
import { param, type Query } from "@/lib/catalog";
import { safePartnerNext } from "@/lib/community";
import { localDemo, supabaseConnection } from "@/lib/config";

export const metadata: Metadata = { title: "Quên mật khẩu Cộng đồng", robots: { index: false, follow: false } };

export default async function CommunityForgotPasswordPage({ searchParams }: { searchParams: Promise<Query> }) {
  const next = safePartnerNext(param(await searchParams, "next"));
  const configured = localDemo() || Boolean(supabaseConnection());
  return <PartnerAccessLayout title="Quên mật khẩu" description="Nhập email tài khoản Cộng đồng để nhận liên kết đặt lại mật khẩu.">
    {configured ? <PartnerForgotPasswordForm /> : <p className="form-message error-message" role="alert">Dịch vụ đặt lại mật khẩu hiện chưa khả dụng.</p>}
    <p className="source-note"><Link className="inline-link" href={{ pathname: "/cong-dong/dang-nhap", query: next ? { next } : {} }}>← Về trang đăng nhập</Link></p>
  </PartnerAccessLayout>;
}
