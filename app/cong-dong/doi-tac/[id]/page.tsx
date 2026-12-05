import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ProfileAvatar } from "@/components/partner-profile";
import { PublicPostCard } from "@/components/community-view";
import { Breadcrumb } from "@/components/public";
import { adminSession } from "@/lib/auth";
import { param, type Query } from "@/lib/catalog";
import { communityPageSize, partnerProfilePath } from "@/lib/community";
import { partnerSession } from "@/lib/community-auth";
import { communityFeed, likesByVisitor } from "@/lib/community-data";
import { partnerProfile } from "@/lib/community-profile";
import { uuid } from "@/lib/data";

export const metadata: Metadata = { title: "Hồ sơ đối tác", robots: { index: false, follow: false } };

export default async function PartnerProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const partner = await partnerSession();
  if (!partner && !await adminSession()) redirect("/cong-dong/dang-nhap");
  const result = await partnerProfile(id);
  if (!result) notFound();
  const { profile } = result;
  const query = await searchParams;
  const page = Math.max(1, Math.min(10000, Number.parseInt(param(query, "trang"), 10) || 1));
  const posts = await communityFeed({ author: id, offset: (page - 1) * communityPageSize, limit: communityPageSize + 1 });
  const shown = posts.slice(0, communityPageSize);
  const likes = await likesByVisitor(shown.map(({ id }) => id));
  const href = (number: number) => partnerProfilePath(id) + (number > 1 ? `?trang=${number}` : "");
  return <div className="og-public og-profile">
    <div className="og-public-wrap og-public-section profile-panel">
      <Breadcrumb items={[["/cong-dong", "Cộng đồng"], [null, "Hồ sơ đối tác"]]} />
      <header className="profile-heading detail-panel">
        <ProfileAvatar profile={profile} />
        <div><h1>{profile.display_name}</h1>{profile.farm_name && <strong>{profile.farm_name}</strong>}</div>
        {profile.bio && <p className="post-body">{profile.bio}</p>}
        {partner?.user_id === id && <div className="product-actions">
          <Link className="button" href="/cong-dong/ho-so">Sửa hồ sơ</Link>
          <Link className="button outline" href="/cong-dong/bai-cua-toi">Bài viết của tôi</Link>
        </div>}
      </header>
      <section className="community-feed profile-posts" aria-label="Bài viết đã đăng">
        <h2>Bài viết đã đăng</h2>
        {shown.length ? shown.map((post) => <PublicPostCard key={post.id} post={post} liked={likes.has(post.id)} displayName={partner?.display_name} />) :
          <p className="dim">Chưa có bài viết ở trang này.</p>}
        {(page > 1 || posts.length > communityPageSize) && <nav className="filters" aria-label="Trang bài viết">
          {page > 1 && <Link className="chip" href={href(page - 1)}>← Trang trước</Link>}
          {posts.length > communityPageSize && <Link className="chip" href={href(page + 1)}>Trang sau →</Link>}
        </nav>}
      </section>
    </div>
  </div>;
}
