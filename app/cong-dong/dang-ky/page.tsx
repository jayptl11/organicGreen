import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PartnerRegistrationForm } from "@/components/community-forms";
import { PartnerAccessLayout } from "@/components/public";
import { communityMemberSession, communityRegistrationAvailable } from "@/lib/community-auth";
import { param, type Query } from "@/lib/catalog";
import { safeCommunityNext } from "@/lib/community";

export const metadata: Metadata = { title: "Đăng ký Cộng đồng", robots: { index: false, follow: false } };

export default async function PartnerRegistrationPage({ searchParams }: { searchParams: Promise<Query> }) {
  const next = safeCommunityNext(param(await searchParams, "next"));
  if (await communityMemberSession()) redirect(next || "/cong-dong");
  return <PartnerAccessLayout title="Đăng ký Cộng đồng" description="Tạo tài khoản và xác thực email bằng mã 6 chữ số để tham gia bình luận.">
    {communityRegistrationAvailable() ? <PartnerRegistrationForm next={next} /> : <p className="form-message error-message">Đăng ký Cộng đồng hiện chưa khả dụng.</p>}
    <div className="partner-access-links">
      <span>Đã có tài khoản?</span>
      <Link className="inline-link" href={{ pathname: "/cong-dong/dang-nhap", query: next ? { next } : {} }}>Đăng nhập</Link>
    </div>
  </PartnerAccessLayout>;
}
