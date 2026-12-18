import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProfileAvatar } from "@/components/partner-profile";
import { PublicPostCard } from "@/components/community-view";
import { Breadcrumb } from "@/components/public";
import { param, type Query } from "@/lib/catalog";
import { communityPageSize, partnerProfilePath } from "@/lib/community";
import { communityMemberSession } from "@/lib/community-auth";
import { likesByVisitor, partnerPublishedPosts } from "@/lib/community-data";
import { partnerProfile } from "@/lib/community-profile";
import { uuid } from "@/lib/data";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!uuid.test(id)) return { title: "Hồ sơ đối tác", robots: { index: false, follow: false } };
  const result = await partnerProfile(id).catch(() => null);
  if (!result || result.profile.profile_hidden || result.profile.status !== "active") {
    return { title: "Hồ sơ đối tác", robots: { index: false, follow: false } };
  }
  return {
    title: result.profile.farm_name ? `${result.profile.display_name} · ${result.profile.farm_name}` : result.profile.display_name,
    description: result.profile.bio || `Bài viết và nhật ký chăn nuôi từ đối tác ${result.profile.display_name} trên Cộng đồng Organic Green.`,
  };
}

export default async function PartnerProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const [result, member, query] = await Promise.all([
    partnerProfile(id),
    communityMemberSession().catch(() => null),
    searchParams,
  ]);
  if (!result) notFound();
  const { profile, privateView } = result;
  const page = Math.max(1, Math.min(10000, Number.parseInt(param(query, "trang"), 10) || 1));
  const posts = await partnerPublishedPosts(id, (page - 1) * communityPageSize, communityPageSize + 1, privateView);
  const shown = posts.slice(0, communityPageSize);
  const likes = await likesByVisitor(shown.map(({ id }) => id)).catch(() => new Set<string>());
  const href = (number: number) => partnerProfilePath(id) + (number > 1 ? `?trang=${number}` : "");
  const isOwner = member?.partner && member.id === id;
  return <div className="og-public og-profile">
    <div className="og-public-wrap og-public-section profile-panel">
      <Breadcrumb items={[["/cong-dong", "Cộng đồng"], [null, profile.display_name]]} />
      {privateView && (profile.profile_hidden || profile.status !== "active") && (
        <p className="form-message warning-message" role="status">
          Hồ sơ này đang ẩn hoặc tạm tắt quyền, chỉ {isOwner ? "bạn" : "quản trị viên"} xem được trang xem trước này.
        </p>
      )}
      <header className="profile-heading detail-panel">
        <ProfileAvatar profile={profile} />
        <div><h1>{profile.display_name}</h1>{profile.farm_name && <strong>{profile.farm_name}</strong>}</div>
        {profile.bio && <p className="post-body">{profile.bio}</p>}
        {isOwner && <div className="product-actions">
          <Link className="button" href="/cong-dong/ho-so">Sửa hồ sơ</Link>
          <Link className="button outline" href="/cong-dong/bai-cua-toi">Bài viết của tôi</Link>
        </div>}
      </header>
      <section className="community-feed profile-posts" aria-label="Bài viết đã đăng">
        <h2>Bài viết đã đăng</h2>
        {shown.length ? shown.map((post) => <PublicPostCard key={post.id} post={post} liked={likes.has(post.id)} displayName={member?.displayName} />) : (
          <div className="empty">
            <p className="dim">{page > 1 ? "Không còn bài viết ở trang này." : "Đối tác chưa có bài viết công khai nào."}</p>
            {page > 1 && <Link className="inline-link" href={href(1)}>← Về trang 1</Link>}
          </div>
        )}
        {(page > 1 || posts.length > communityPageSize) && <nav className="filters pager" aria-label="Trang bài viết">
          {page > 1 && <Link className="chip" href={href(page - 1)}>← Trang trước</Link>}
          <span className="og-page-count">Trang {page}</span>
          {posts.length > communityPageSize && <Link className="chip" href={href(page + 1)}>Trang sau →</Link>}
        </nav>}
      </section>
    </div>
  </div>;
}
