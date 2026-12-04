import type { Metadata } from "next";
import { AcceptInviteForm } from "@/components/community-forms";
import { PartnerAccessLayout } from "@/components/public";

export const metadata: Metadata = { title: "Kích hoạt tài khoản đối tác", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function InvitePage() {
  return <PartnerAccessLayout title="Kích hoạt tài khoản" description="Đặt mật khẩu cho tài khoản đối tác được mời.">
      <AcceptInviteForm />
  </PartnerAccessLayout>;
}
