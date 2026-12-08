import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { PenLine } from "lucide-react";
import { PostEditor } from "@/components/community-forms";
import { PublicMasthead } from "@/components/public";
import { PublicPostCard } from "@/components/community-view";
import { communityPageSize, topics, type Topic } from "@/lib/community";
import { communityFeed, likesByVisitor } from "@/lib/community-data";
import { partnerSession } from "@/lib/community-auth";
import { param, type Query } from "@/lib/catalog";
import { partnerRegistrationAvailable } from "@/lib/partner-applications";

export const metadata: Metadata = {
  title: "Nhật ký trang trại",
  description: "Câu chuyện, hỏi đáp và kinh nghiệm từ cộng đồng đối tác Organic Green.",
  alternates: { canonical: "/cong-dong" },
};

export default async function CommunityPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const rawTopic = param(query, "chu-de");
  const topic = Object.hasOwn(topics, rawTopic) ? rawTopic as Topic : undefined;
  const page = Math.max(1, Math.min(10000, Number.parseInt(param(query, "trang"), 10) || 1));
  const [partner, rows] = await Promise.all([
    partnerSession(), communityFeed({ topic, offset: (page - 1) * communityPageSize, limit: communityPageSize + 1 }),
  ]);
  const posts = rows.slice(0, communityPageSize);
  const likes = await likesByVisitor(posts.map(({ id }) => id));
  const url = (key = "", pageNumber = 1) => {
    const search = new URLSearchParams();
    if (key) search.set("chu-de", key);
    if (pageNumber > 1) search.set("trang", String(pageNumber));
    return "/cong-dong" + (search.size ? "?" + search : "");
  };
  return <div className="og-public og-community">
    <PublicMasthead title="Cộng đồng" crumbs={[[null, "Cộng đồng"]]}
      description="Nhật ký trang trại, hỏi đáp và kinh nghiệm từ đối tác Organic Green.">
      {!partner && <Link className="button" href="/cong-dong/dang-nhap">Đăng nhập đối tác</Link>}
      {!partner && partnerRegistrationAvailable() && <Link className="button outline" href="/cong-dong/dang-ky">Đăng ký đối tác</Link>}
    </PublicMasthead>
    <div className="og-public-wrap community-content">
      <section className="community-feed" aria-label="Bảng tin cộng đồng">
        {partner && <details className="detail-panel community-composer">
          <summary><PenLine size={19} aria-hidden="true" /> Bạn muốn chia sẻ gì?</summary>
          <PostEditor id={randomUUID()} revision={0} initial={null} />
        </details>}
        {partner && <nav className="community-member-nav" aria-label="Góc đối tác">
          <Link className="chip" href="/cong-dong/ho-so">Hồ sơ của tôi</Link>
          <Link className="chip" href="/cong-dong/bai-cua-toi">Bài viết của tôi</Link>
        </nav>}
        <nav className="filters og-public-segments" aria-label="Chủ đề cộng đồng">
          {[["", "Tất cả"], ...Object.entries(topics)].map(([key, label]) =>
            <Link className={"chip" + ((topic || "") === key ? " active" : "")} href={url(key)} key={key}
              aria-current={(topic || "") === key ? "true" : undefined}>{label}</Link>)}
        </nav>
        {posts.length ? posts.map((post) => <PublicPostCard key={post.id} post={post} featured={post.pinned && page === 1}
          liked={likes.has(post.id)} displayName={partner?.display_name} />)
          : <div className="empty"><h2>Chưa có bài viết</h2><p>{topic || page > 1 ? "Xem các bài ở chủ đề khác." : "Bài của đối tác sẽ xuất hiện sau khi được duyệt."}</p>
            {(topic || page > 1) && <Link className="inline-link" href="/cong-dong">Xem bảng tin</Link>}</div>}
        {(page > 1 || rows.length > communityPageSize) && <nav className="filters pager" aria-label="Trang bảng tin">
          {page > 1 && <Link className="chip" href={url(topic, page - 1)}>← Trang trước</Link>}
          {rows.length > communityPageSize && <Link className="chip" href={url(topic, page + 1)}>Trang sau →</Link>}
        </nav>}
      </section>
      <aside className="community-side">
        {partner && <section className="sidebar-panel community-member-sidebar"><h2>Góc đối tác</h2><p>{partner.display_name}</p>
          <div className="profile-links"><Link className="inline-link" href="/cong-dong/ho-so">Hồ sơ của tôi</Link>
            <Link className="inline-link" href="/cong-dong/bai-cua-toi">Bài viết của tôi</Link></div></section>}
        {!partner && <section className="sidebar-panel"><h2>Tham gia cộng đồng</h2>
          <p>Bạn có thể đọc, thích và gửi bình luận. Đối tác có tài khoản đã kích hoạt có thể gửi bài để duyệt.</p></section>}
        <section className="sidebar-panel"><h2>Thức ăn chăn nuôi</h2><p>Tra cứu theo vật nuôi và giai đoạn nuôi.</p>
          <Link className="inline-link" href="/#chon-giai-phap">Tìm sản phẩm</Link></section>
      </aside>
    </div>
  </div>;
}
