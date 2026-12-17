import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PartnerLoginForm } from "@/components/community-forms";
import { PartnerAccessLayout } from "@/components/public";
import { communityMemberSession, communityRegistrationAvailable } from "@/lib/community-auth";
import { localDemo, supabaseConnection } from "@/lib/config";
import { param, type Query } from "@/lib/catalog";
import { safeCommunityNext } from "@/lib/community";

export const metadata: Metadata = { title: "Đăng nhập Cộng đồng", robots: { index: false, follow: false } };

export default async function PartnerLoginPage({ searchParams }: { searchParams: Promise<Query> }) {
  const next = safeCommunityNext(param(await searchParams, "next"));
  const member = await communityMemberSession();
  if (member) redirect(next || (member.partner ? "/cong-dong/bai-cua-toi" : "/cong-dong"));
  return <PartnerAccessLayout title="Đăng nhập Cộng đồng" description="Đăng nhập bằng email và mật khẩu để tham gia Cộng đồng Organic Green.">
      {localDemo() || supabaseConnection() ? <PartnerLoginForm next={next} /> : <p className="form-message error-message">Dịch vụ đăng nhập chưa được cấu hình.</p>}
      {communityRegistrationAvailable() && <div className="partner-access-links">
        <span>Chưa có tài khoản?</span>
        <Link className="button outline" href={{ pathname: "/cong-dong/dang-ky", query: next ? { next } : {} }}>Đăng ký</Link>
      </div>}
      <Link className="inline-link error-return" href="/cong-dong">← Quay lại Cộng đồng</Link>
  </PartnerAccessLayout>;
}
