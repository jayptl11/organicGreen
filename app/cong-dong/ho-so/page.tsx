import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { partnerLogoutAction } from "@/app/community-actions";
import { PartnerChangePasswordForm } from "@/components/community-forms";
import { ProfileForm } from "@/components/partner-profile";
import { PublicMasthead } from "@/components/public";
import { communityMemberSession, requireCommunityProfile } from "@/lib/community-auth";
import { partnerProfile } from "@/lib/community-profile";
import { partnerLabels, partnerProfilePath } from "@/lib/community";

export const metadata: Metadata = { title: "Hồ sơ của tôi", robots: { index: false, follow: false } };

export default async function MyProfile() {
  if ((await communityMemberSession())?.admin) redirect("/quan-tri/tai-khoan");
  const partner = await requireCommunityProfile();
  const result = await partnerProfile(partner.user_id);
  if (!result) notFound();
  const { profile } = result;
  return <div className="og-public og-profile">
    <PublicMasthead title="Hồ sơ của tôi" crumbs={[["/cong-dong", "Cộng đồng"], [null, "Hồ sơ của tôi"]]}>
      <Link className="button outline" href={partnerProfilePath(profile.user_id)}>Xem trang công khai</Link>
      <Link className="button outline" href="/cong-dong/bai-cua-toi">Bài viết của tôi</Link>
      <form action={partnerLogoutAction}><button className="button outline">Đăng xuất</button></form>
    </PublicMasthead>
    <div className="og-public-wrap og-public-section profile-stack">
      <section className="detail-panel profile-panel">
        <h2>Thông tin trang trại & hiển thị</h2>
        <p className="dim profile-account">{profile.email} · {partnerLabels[profile.status]}</p>
        {profile.profile_hidden && (
          <p className="form-message warning-message" role="status">
            Trang hồ sơ công khai của bạn hiện đang được quản trị tạm ẩn với khách truy cập.
          </p>
        )}
        <ProfileForm profile={profile} />
      </section>
      <section className="detail-panel profile-panel" id="doi-mat-khau">
        <h2>Đổi mật khẩu</h2>
        <p className="dim">Cập nhật mật khẩu đăng nhập tài khoản Cộng đồng.</p>
        <PartnerChangePasswordForm />
      </section>
    </div>
  </div>;
}
