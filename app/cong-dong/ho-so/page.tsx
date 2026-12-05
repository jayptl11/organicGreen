import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProfileForm } from "@/components/partner-profile";
import { PublicMasthead } from "@/components/public";
import { requirePartner } from "@/lib/community-auth";
import { partnerProfile } from "@/lib/community-profile";
import { partnerLabels, partnerProfilePath } from "@/lib/community";

export const metadata: Metadata = { title: "Hồ sơ của tôi", robots: { index: false, follow: false } };

export default async function MyProfile() {
  const partner = await requirePartner();
  const result = await partnerProfile(partner.user_id);
  if (!result) notFound();
  const { profile } = result;
  return <div className="og-public og-profile">
    <PublicMasthead title="Hồ sơ của tôi" crumbs={[["/cong-dong", "Cộng đồng"], [null, "Hồ sơ của tôi"]]}>
      <Link className="button outline" href={partnerProfilePath(profile.user_id)}>Xem hồ sơ</Link>
      <Link className="button outline" href="/cong-dong/bai-cua-toi">Bài viết của tôi</Link>
    </PublicMasthead>
    <div className="og-public-wrap og-public-section">
      <section className="detail-panel profile-panel">
        <p className="dim profile-account">{profile.email} · {partnerLabels[profile.status]}</p>
        <ProfileForm profile={profile} />
      </section>
    </div>
  </div>;
}
