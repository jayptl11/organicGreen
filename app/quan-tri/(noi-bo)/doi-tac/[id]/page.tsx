import Link from "next/link";
import { notFound } from "next/navigation";
import { InvitePartnerForm, PartnerStatusForm } from "@/components/community-forms";
import { ProfileForm } from "@/components/partner-profile";
import { requireAdmin } from "@/lib/auth";
import { partnerLabels, partnerProfilePath } from "@/lib/community";
import { partnerProfile } from "@/lib/community-profile";
import { uuid } from "@/lib/data";

export default async function AdminPartnerProfile({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const result = await partnerProfile(id);
  if (!result?.privateView) notFound();
  const { profile } = result;
  return <>
    <Link className="inline-link" href="/quan-tri/doi-tac">← Đối tác</Link>
    <div className="section-heading"><h1>{profile.display_name}</h1>
      <Link className="button outline" href={partnerProfilePath(id)}>Xem hồ sơ</Link>
    </div>
    <section className="admin-panel detail-panel profile-panel">
      <p className="dim profile-account">{profile.email} · {partnerLabels[profile.status]}</p>
      <ProfileForm profile={profile} admin />
    </section>
    <section className="admin-panel detail-panel profile-panel">
      <h2>Quyền đăng bài</h2>
      {profile.status === "invited" ? <InvitePartnerForm partner={profile} /> : <PartnerStatusForm partner={profile} />}
    </section>
  </>;
}
