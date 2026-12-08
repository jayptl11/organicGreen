import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PartnerRegistrationForm } from "@/components/community-forms";
import { PartnerAccessLayout } from "@/components/public";
import { partnerSession } from "@/lib/community-auth";
import { partnerRegistrationAvailable } from "@/lib/partner-applications";

export const metadata: Metadata = { title: "Đăng ký đối tác", robots: { index: false, follow: false } };

export default async function PartnerRegistrationPage() {
  if (await partnerSession()) redirect("/cong-dong/bai-cua-toi");
  return <PartnerAccessLayout title="Đăng ký đối tác" description="Gửi thông tin để Organic Green xét duyệt. Khi được duyệt, bạn sẽ nhận email để đặt mật khẩu và tham gia Cộng đồng.">
    {partnerRegistrationAvailable() ? <PartnerRegistrationForm /> : <p className="form-message error-message">Đăng ký đối tác hiện chưa khả dụng.</p>}
    <div className="partner-access-links">
      <span>Đã có tài khoản?</span>
      <Link className="inline-link" href="/cong-dong/dang-nhap">Đăng nhập</Link>
    </div>
  </PartnerAccessLayout>;
}
