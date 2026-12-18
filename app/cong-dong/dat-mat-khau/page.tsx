import type { Metadata } from "next";
import Link from "next/link";
import { AcceptInviteForm } from "@/components/community-forms";
import { PartnerAccessLayout } from "@/components/public";
import { adminSession } from "@/lib/auth";
import { communityMemberSession } from "@/lib/community-auth";

export const metadata: Metadata = { title: "Đặt mật khẩu Cộng đồng", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function InvitePage() {
  const [member, admin] = await Promise.all([communityMemberSession().catch(() => null), adminSession().catch(() => null)]);
  return <PartnerAccessLayout title="Đặt mật khẩu Cộng đồng" description="Dùng liên kết trong email để đặt mật khẩu cho tài khoản Cộng đồng.">
    {(member || admin) && (
      <p className="form-message warning-message" role="status">
        Trình duyệt đang có phiên đăng nhập. Khi đặt mật khẩu, trình duyệt sẽ chuyển sang tài khoản gắn với liên kết này.
      </p>
    )}
    <AcceptInviteForm />
    <p className="source-note"><Link className="inline-link" href="/cong-dong/dang-nhap">← Về trang đăng nhập</Link></p>
  </PartnerAccessLayout>;
}
