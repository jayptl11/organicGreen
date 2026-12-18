import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { partnerLogoutAction } from "@/app/community-actions";
import { CommunityComposer } from "@/components/community-composer";
import { PublicMasthead } from "@/components/public";
import { PublicPostCard } from "@/components/community-view";
import { communityPageSize, topics, type Topic } from "@/lib/community";
import { likesByVisitor } from "@/lib/community-data";
import { readPublicCommunityFeed } from "@/lib/public-community-cache";
import { communityMemberSession, communityRegistrationAvailable, partnerSession } from "@/lib/community-auth";
import { param, type Query } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Cộng đồng",
  description: "Nhật ký trang trại, hỏi đáp và kinh nghiệm từ cộng đồng đối tác Organic Green.",
  alternates: { canonical: "/cong-dong" },
};

export default async function CommunityPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const rawTopic = param(query, "chu-de");
  const topic = Object.hasOwn(topics, rawTopic) ? rawTopic as Topic : undefined;
  const page = Math.max(1, Math.min(10000, Number.parseInt(param(query, "trang"), 10) || 1));
  const partner = partnerSession().catch(() => null);
  const member = communityMemberSession().catch(() => null);
  const url = (key = "", pageNumber = 1) => {
    const search = new URLSearchParams();
    if (key) search.set("chu-de", key);
    if (pageNumber > 1) search.set("trang", String(pageNumber));
    return "/cong-dong" + (search.size ? "?" + search : "");
  };
  return <div className="og-public og-community">
    <PublicMasthead title="Cộng đồng" crumbs={[[null, "Cộng đồng"]]}
      description="Nhật ký trang trại, hỏi đáp và kinh nghiệm từ đối tác Organic Green.">
      <Suspense fallback={null}><CommunityAccess member={member} /></Suspense>
    </PublicMasthead>
    <div className="og-public-wrap community-content">
      <section className="community-feed" aria-label="Bảng tin cộng đồng">
        <Suspense fallback={null}><PartnerTools partner={partner} /></Suspense>
        <nav className="filters og-public-segments" aria-label="Chủ đề cộng đồng">
          {[["", "Tất cả"], ...Object.entries(topics)].map(([key, label]) =>
            <Link className={"chip" + ((topic || "") === key ? " active" : "")} href={url(key)} key={key}
              aria-current={(topic || "") === key ? "true" : undefined}>{label}</Link>)}
        </nav>
        <Suspense fallback={<div className="empty" role="status">Đang tải bảng tin…</div>}>
          <CommunityPosts topic={topic} page={page} member={member} url={url} />
        </Suspense>
      </section>
      <aside className="community-side">
        <Suspense fallback={null}><PartnerSidebar partner={partner} /></Suspense>
        <section className="sidebar-panel"><h2>Thức ăn chăn nuôi</h2><p>Tra cứu theo vật nuôi và giai đoạn nuôi.</p>
          <Link className="inline-link" href="/#chon-giai-phap">Tìm sản phẩm</Link></section>
      </aside>
    </div>
  </div>;
}

type PartnerLookup = ReturnType<typeof partnerSession>;
type MemberLookup = ReturnType<typeof communityMemberSession>;

async function CommunityAccess({ member }: { member: MemberLookup }) {
  const account = await member;
  if (account?.partner) return null;
  if (account) return <form action={partnerLogoutAction}><button className="button outline">Đăng xuất</button></form>;
  return <><Link className="button" href="/cong-dong/dang-nhap?next=/cong-dong">Đăng nhập</Link>
    {communityRegistrationAvailable() && <Link className="button outline" href="/cong-dong/dang-ky">Đăng ký</Link>}</>;
}

async function PartnerTools({ partner }: { partner: PartnerLookup }) {
  const member = await partner;
  if (!member) return null;
  return <><CommunityComposer id={randomUUID()} />
    <div className="community-member-nav" aria-label="Góc đối tác">
      <span className="community-member-name">Xin chào, <strong>{member.display_name}</strong></span>
      <nav className="filters" aria-label="Lối tắt đối tác">
        <Link className="chip" href="/cong-dong/ho-so">Hồ sơ của tôi</Link>
        <Link className="chip" href="/cong-dong/bai-cua-toi">Bài viết của tôi</Link>
        <form action={partnerLogoutAction}><button type="submit" className="chip">Đăng xuất</button></form>
      </nav>
    </div>
  </>;
}

async function PartnerSidebar({ partner }: { partner: PartnerLookup }) {
  const member = await partner;
  return member ? <section className="sidebar-panel community-member-sidebar"><h2>Góc đối tác</h2><p>{member.display_name}</p>
    <div className="profile-links">
      <Link className="inline-link" href="/cong-dong/ho-so">Hồ sơ của tôi</Link>
      <Link className="inline-link" href="/cong-dong/bai-cua-toi">Bài viết của tôi</Link>
      <form action={partnerLogoutAction}><button type="submit" className="link-button danger-link">Đăng xuất</button></form>
    </div></section> :
    <section className="sidebar-panel"><h2>Tham gia cộng đồng</h2>
      <p>Đăng nhập để bình luận. Đối tác đã kích hoạt có thể gửi bài để duyệt.</p></section>;
}

async function CommunityPosts({ topic, page, member, url }: {
  topic?: Topic; page: number; member: MemberLookup; url: (topic?: string, page?: number) => string;
}) {
  const rows = await readPublicCommunityFeed(topic, page).catch(() => null);
  if (!rows) return <div className="empty"><p>Chưa tải được bảng tin.</p><a className="inline-link" href={url(topic, page)}>Tải lại trang</a></div>;
  const posts = rows.slice(0, communityPageSize);
  const viewerName = member.then(account => account?.displayName);
  const viewer = Promise.all([viewerName, likesByVisitor(posts.map(({ id }) => id)).catch(() => new Set<string>())])
    .then(([displayName, likes]) => ({ displayName, likes }));
  return <>
    {posts.length ? posts.map(post => <PublicPostCard key={post.id} post={post} featured={post.pinned && page === 1} viewer={viewer} />)
      : <div className="empty"><h2>Chưa có bài viết</h2><p>{topic || page > 1 ? "Xem các bài ở chủ đề khác." : "Bài của đối tác sẽ xuất hiện sau khi được duyệt."}</p>
        {(topic || page > 1) && <Link className="inline-link" href="/cong-dong">Xem bảng tin</Link>}</div>}
    {(page > 1 || rows.length > communityPageSize) && <nav className="filters pager" aria-label="Trang bảng tin">
      {page > 1 && <Link className="chip" href={url(topic, page - 1)}>← Trang trước</Link>}
      <span className="og-page-count">Trang {page}</span>
      {rows.length > communityPageSize && <Link className="chip" href={url(topic, page + 1)}>Trang sau →</Link>}
    </nav>}
  </>;
}
