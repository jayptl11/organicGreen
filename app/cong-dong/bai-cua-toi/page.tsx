import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { partnerLogoutAction } from "@/app/community-actions";
import { DeleteOwnPostForm } from "@/components/community-forms";
import { PublicMasthead } from "@/components/public";
import { AIReviewRefresh } from "@/components/ai-review-refresh";
import { AIReviewResult } from "@/components/ai-review-result";
import { communityMemberSession, requireCommunityProfile } from "@/lib/community-auth";
import { partnerPosts } from "@/lib/community-data";
import { aiReviews } from "@/lib/ai-moderation";
import { postLabel, postPath, reviewLabels, topics } from "@/lib/community";
import { dateInVietnam, param, type Query } from "@/lib/catalog";

export const metadata: Metadata = { title: "Bài viết của tôi", robots: { index: false, follow: false } };

const filters = [
  ["", "Tất cả"],
  ["pending", "Chờ duyệt"],
  ["changes", "Cần sửa"],
  ["approved", "Đã đăng"],
  ["hidden", "Đã ẩn"],
] as const;

export default async function MyPosts({ searchParams }: { searchParams: Promise<Query> }) {
  if ((await communityMemberSession())?.admin) redirect("/quan-tri/kiem-duyet?muc=tat-ca");
  const partner = await requireCommunityProfile();
  const [posts, query] = await Promise.all([partnerPosts(partner.user_id), searchParams]);
  const filter = param(query, "trangthai");
  const filtered = posts.filter((post) => {
    if (!filter) return true;
    if (filter === "hidden") return post.hidden;
    if (filter === "approved") return post.review_state === "approved" && !post.hidden;
    return post.review_state === filter;
  });
  const reviews = await aiReviews("post", filtered.map(post => post.id)).catch(() => new Map());
  const reviewing = filtered.some(post => {
    const review = reviews.get(post.id);
    return post.review_state === "pending" && review?.revision === post.revision && review.state === "running";
  });
  const counts: Record<string, number> = {
    "": posts.length,
    pending: posts.filter((p) => p.review_state === "pending").length,
    changes: posts.filter((p) => p.review_state === "changes").length,
    approved: posts.filter((p) => p.review_state === "approved" && !p.hidden).length,
    hidden: posts.filter((p) => p.hidden).length,
  };

  return <div className="og-public og-partner-posts">
    <AIReviewRefresh active={reviewing} />
    <PublicMasthead title="Bài viết của tôi" crumbs={[["/cong-dong", "Cộng đồng"], [null, "Bài viết của tôi"]]}
      description={partner.display_name}>
      {partner.status === "active" && <Link className="button" href="/cong-dong/viet-bai">Viết bài</Link>}
      <Link className="button outline" href="/cong-dong/ho-so">Hồ sơ của tôi</Link>
      <form action={partnerLogoutAction}><button className="button outline">Đăng xuất</button></form>
    </PublicMasthead>
    <div className="og-public-wrap og-public-section">
      {partner.status === "disabled" && <p className="form-message warning-message">Quyền đăng bài của bạn đang tạm dừng.</p>}
      {param(query, "da-gui") && (
        <p role="status" className="form-message success-message">
          Đã gửi bài thành công. Bạn có thể theo dõi trạng thái duyệt ngay bên dưới.
        </p>
      )}
      {posts.length > 0 && <nav className="filters" aria-label="Lọc theo trạng thái bài viết">
        {filters.map(([key, label]) => (
          <Link key={key} href={key ? `/cong-dong/bai-cua-toi?trangthai=${key}` : "/cong-dong/bai-cua-toi"}
            className={"chip" + (filter === key ? " active" : "")}
            aria-current={filter === key ? "true" : undefined}>
            {label} ({counts[key] ?? 0})
          </Link>
        ))}
      </nav>}
      <div className="partner-posts">{filtered.length ? filtered.map((post) => {
        const content = post.pending ?? post.approved;
        if (!content) return null;
        const latest = reviews.get(post.id);
        const review = post.review_state === "pending" && latest?.revision === post.revision ? latest :
          post.review_state === "approved" && latest?.revision === post.revision - 1 && latest.auto_applied ? latest : undefined;
        return <article className="detail-panel" key={post.id}>
          <div className="filters">
            <span className="tag">{topics[content.topic]}</span>
            <span className={"tag status-" + post.review_state}>{reviewLabels[post.review_state]}</span>
            {post.hidden && <span className="tag status-muted">Đã ẩn</span>}
            <time className="dim" dateTime={post.updated_at}>Cập nhật {dateInVietnam(post.updated_at)}</time>
          </div>
          <h2>{postLabel(content)}</h2>
          <AIReviewResult review={review} author />
          {post.review_reason && <p className="form-message warning-message review-reason"><strong>Lý do cần sửa:</strong> {post.review_reason}</p>}
          {post.approved && !post.hidden && post.review_state !== "approved" && <p className="dim">Bản đã duyệt trước đó vẫn đang hiển thị công khai.</p>}
          {post.review_state === "pending" && <p className="dim">Bài đang trong hàng chờ duyệt. Bạn có thể rút bài nếu muốn hủy gửi.</p>}
          <div className="product-actions">
            {partner.status === "active" && post.review_state !== "pending" && <Link className="inline-link" href={"/cong-dong/viet-bai?bai=" + post.id}>Sửa bài</Link>}
            {post.approved && !post.hidden && <Link className="inline-link" href={postPath(post.slug)}>Xem bài công khai</Link>}
            {partner.status === "active" && <DeleteOwnPostForm id={post.id} revision={post.revision} pendingOnly={post.review_state === "pending" && !post.approved} />}
          </div>
        </article>;
      }) : <div className="empty">
        <h3>{filter ? "Không có bài ở trạng thái này." : "Bạn chưa gửi bài nào."}</h3>
        <p>{filter ? "Chọn mục khác để xem các bài viết của bạn." : "Bài bạn gửi sẽ xuất hiện ở đây cùng trạng thái duyệt."}</p>
        <div className="product-actions">
          {filter ? <Link className="button outline" href="/cong-dong/bai-cua-toi">Xem tất cả bài</Link>
            : partner.status === "active" && <Link className="button" href="/cong-dong/viet-bai">Viết bài đầu tiên</Link>}
        </div>
      </div>}</div>
    </div>
  </div>;
}
