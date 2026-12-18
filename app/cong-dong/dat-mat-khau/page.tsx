import type { Metadata } from "next";
import Link from "next/link";
import { AcceptInviteForm } from "@/components/community-forms";
import { PartnerAccessLayout } from "@/components/public";
import { adminSession } from "@/lib/auth";
import { partnerSession } from "@/lib/community-auth";

export const metadata: Metadata = { title: "Đặt mật khẩu đối tác", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function InvitePage() {
  const [partner, admin] = await Promise.all([partnerSession().catch(() => null), adminSession().catch(() => null)]);
  return <PartnerAccessLayout title="Đặt mật khẩu đối tác" description="Nhập mật khẩu mới tối thiểu 10 ký tự để kích hoạt hoặc khôi phục tài khoản đối tác.">
    {(partner || admin) && (
      <p className="form-message warning-message" role="status">
        Trình duyệt này đang đăng nhập sẵn ({partner ? `Đối tác: ${partner.email}` : `Quản trị: ${admin?.email}`}). Nếu bạn đặt mật khẩu mới tại đây, phiên đăng nhập hiện tại sẽ được thay thế.
      </p>
    )}
    <AcceptInviteForm />
    <p className="source-note"><Link className="inline-link" href="/cong-dong/dang-nhap">← Quay lại đăng nhập đối tác</Link></p>
  </PartnerAccessLayout>;
}
