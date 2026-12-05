import type { Metadata } from "next";
import Link from "next/link";
import { partnerLogoutAction } from "@/app/community-actions";
import { PublicMasthead } from "@/components/public";
import { requirePartner } from "@/lib/community-auth";
import { partnerPosts } from "@/lib/community-data";
import { postLabel, postPath, reviewLabels, topics } from "@/lib/community";
import { param, type Query } from "@/lib/catalog";

export const metadata: Metadata = { title: "Bài viết của tôi", robots: { index: false, follow: false } };

export default async function MyPosts({ searchParams }: { searchParams: Promise<Query> }) {
  const partner = await requirePartner();
  const [posts, query] = await Promise.all([partnerPosts(partner.user_id), searchParams]);
  return <div className="og-public og-partner-posts">
    <PublicMasthead title="Bài viết của tôi" crumbs={[["/cong-dong", "Cộng đồng"], [null, "Bài viết của tôi"]]}
      description={partner.display_name}>
        <Link className="button" href="/cong-dong/viet-bai">Viết bài</Link>
        <Link className="button outline" href="/cong-dong/ho-so">Hồ sơ của tôi</Link>
        <form action={partnerLogoutAction}><button className="button outline">Đăng xuất</button></form>
    </PublicMasthead>
    <div className="og-public-wrap og-public-section">
      {param(query, "da-gui") && <p role="status" className="form-message success-message">Đã gửi bài. Bài đang chờ duyệt.</p>}
      <div className="partner-posts">{posts.length ? posts.map((post) => {
        const content = post.pending ?? post.approved;
        if (!content) return null;
        return <article className="detail-panel" key={post.id}>
          <div className="filters"><span className="tag">{topics[content.topic]}</span>
            <span className={"tag" + (post.hidden ? " status-muted" : " status-" + post.review_state)}>
              {post.hidden ? "Đã ẩn" : reviewLabels[post.review_state]}
            </span></div>
          <h2>{postLabel(content)}</h2>
          {post.review_reason && <p className="review-reason">Lý do cần sửa: {post.review_reason}</p>}
          {post.approved && !post.hidden && post.review_state !== "approved" && <p>Bản đã duyệt vẫn đang hiển thị.</p>}
          <div className="product-actions">
            {post.review_state !== "pending" && <Link className="inline-link" href={"/cong-dong/viet-bai?bai=" + post.id}>Sửa bài ↗</Link>}
            {post.approved && !post.hidden && <Link className="inline-link" href={postPath(post.slug)}>Xem bài công khai ↗</Link>}
          </div>
        </article>;
      }) : <div className="empty"><h3>Bạn chưa gửi bài nào.</h3><p>Bài bạn gửi sẽ xuất hiện ở đây cùng trạng thái duyệt.</p></div>}</div>
    </div>
  </div>;
}
