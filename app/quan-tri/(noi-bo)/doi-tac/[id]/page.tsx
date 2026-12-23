import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminResetPartnerForm, InvitePartnerForm, PartnerStatusForm } from "@/components/community-forms";
import { ProfileForm } from "@/components/partner-profile";
import { requireAdmin } from "@/lib/auth";
import { dateInVietnam, param, type Query } from "@/lib/catalog";
import { adminListReturn } from "@/lib/admin-list-links";
import { partnerLabels, partnerProfilePath, postLabel, reviewLabels, topics } from "@/lib/community";
import { communityPostsByAuthorForAdmin } from "@/lib/community-data";
import { partnerProfile } from "@/lib/community-profile";
import { uuid } from "@/lib/data";

export default async function AdminPartnerProfile({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  await requireAdmin();
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const [result, posts] = await Promise.all([
    partnerProfile(id),
    communityPostsByAuthorForAdmin(id, 20).catch(() => []),
  ]);
  if (!result?.privateView) notFound();
  const { profile } = result;
  return <>
    <Link className="inline-link" href={adminListReturn(param(await searchParams, "ve"), "/quan-tri/doi-tac")}>← Thành viên</Link>
    <div className="section-heading">
      <h1>{profile.display_name}</h1>
      <Link className="button outline" href={partnerProfilePath(id)} target="_blank" rel="noopener noreferrer">Xem hồ sơ công khai ↗</Link>
    </div>
    <section className="admin-panel detail-panel profile-panel">
      <p className="dim profile-account">{profile.email} · {partnerLabels[profile.status]}</p>
      <ProfileForm profile={profile} admin />
    </section>
    <section className="admin-panel detail-panel profile-panel">
      <h2>Quyền đăng bài & Tài khoản</h2>
      <div className="product-actions">
        {profile.status === "invited" ? <InvitePartnerForm partner={profile} /> : <>
          {profile.status === "active" && <AdminResetPartnerForm partner={profile} />}
          <PartnerStatusForm partner={profile} />
        </>}
      </div>
    </section>
    <section className="admin-panel detail-panel">
      <h2>Bài viết gần đây ({posts.length})</h2>
      {posts.length ? <div className="table-wrap"><table>
        <thead><tr><th scope="col">Bài viết</th><th scope="col">Chủ đề</th><th scope="col">Trạng thái</th><th scope="col">Cập nhật</th></tr></thead>
        <tbody>{posts.map((post) => {
          const content = post.pending ?? post.approved;
          return <tr key={post.id}>
            <td><Link className="inline-link" href={`/quan-tri/kiem-duyet/${post.id}`}>{content ? postLabel(content) : post.slug}</Link></td>
            <td>{content ? topics[content.topic] : "—"}</td>
            <td><span className="tag">{reviewLabels[post.review_state]}{post.hidden ? " · Đã ẩn" : ""}</span></td>
            <td>{dateInVietnam(post.updated_at)}</td>
          </tr>;
        })}</tbody>
      </table></div> : <p className="dim">Thành viên chưa có bài viết nào trên Cộng đồng.</p>}
    </section>
  </>;
}

export const metadata = { title: "Hồ sơ thành viên" };
