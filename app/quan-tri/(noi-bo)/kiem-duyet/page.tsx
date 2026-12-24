import type { Metadata } from "next";
import { moderationModeFor } from "@/lib/ai-config";
import Link from "next/link";
import { AIReviewForm } from "@/components/ai-review-form";
import { AIReviewRefresh } from "@/components/ai-review-refresh";
import { AIReviewResult } from "@/components/ai-review-result";
import { ModerateCommentForm } from "@/components/community-forms";
import { readAdminCounts } from "@/lib/admin-dashboard";
import { communityPostsByIdsForAdmin, commentsForAdmin, communityPostsForAdmin } from "@/lib/community-data";
import { partnersForAdmin } from "@/lib/community-auth";
import { requireAdmin } from "@/lib/auth";
import { aiReviews } from "@/lib/ai-moderation";
import { adminDetailHref } from "@/lib/admin-list-links";
import { readAISettings } from "@/lib/ai-store";
import { dateInVietnam, param, type Query } from "@/lib/catalog";
import { adminWritePostPath, commentLabels, postExcerpt, postLabel, reviewLabels, topics, type CommentStatus } from "@/lib/community";

export const metadata: Metadata = { title: "Kiểm duyệt cộng đồng" };

export default async function ModerationQueue({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const tab = param(query, "muc");
  const rawStatus = param(query, "trangthai");
  const status = (Object.hasOwn(commentLabels, rawStatus) ? rawStatus : "pending") as CommentStatus;
  const pageSize = 25;
  const page = Math.max(1, Math.min(10000, Number.parseInt(param(query, "trang"), 10) || 1));
  const offset = (page - 1) * pageSize;
  const [posts, comments, ai, counts] = await Promise.all([
    tab === "binh-luan" ? [] : communityPostsForAdmin(tab === "tat-ca" ? "all" : "pending", offset, pageSize + 1),
    tab === "binh-luan" ? commentsForAdmin(status, offset, pageSize + 1) : [],
    readAISettings().catch(() => null),
    readAdminCounts().catch(() => null),
  ]);
  const shownPosts = posts.slice(0, pageSize);
  const shownComments = comments.slice(0, pageSize);
  const authorIds = [...new Set(shownPosts.filter(post => !post.admin_author_id).map(({ author_id }) => author_id)
    .filter((id): id is string => Boolean(id && id !== "organic-green-ai")))];
  const [partners, commentPosts, reviews] = await Promise.all([
    authorIds.length ? partnersForAdmin(authorIds) : [],
    tab === "binh-luan" && shownComments.length ? communityPostsByIdsForAdmin(shownComments.map(({ post_id }) => post_id)).catch(() => new Map()) : new Map(),
    aiReviews(tab === "binh-luan" ? "comment" : "post", (tab === "binh-luan" ? shownComments : shownPosts).map(({ id }) => id)).catch(() => new Map()),
  ]);
  const authors = new Map(partners.map((partner) => [partner.user_id, partner.display_name]));
  const aiEnabled = moderationModeFor(ai, tab === "binh-luan" ? "comment" : "post") !== "off";
  const hasNext = posts.length > pageSize || comments.length > pageSize;
  const reviewing = tab === "binh-luan" ?
    shownComments.some(comment => {
      const review = reviews.get(comment.id);
      return comment.status === "pending" && review?.revision === (comment.revision ?? 0) && review.state === "running";
    }) : shownPosts.some(post => {
      const review = reviews.get(post.id);
      return post.review_state === "pending" && review?.revision === post.revision && review.state === "running";
    });

  const tabs = [
    ["", `Bài chờ duyệt${counts ? ` (${counts.pendingPosts})` : ""}`],
    ["tat-ca", "Tất cả bài"],
    ["binh-luan", `Bình luận${counts ? ` (${counts.pendingComments} chờ)` : ""}`],
  ];

  function queueUrl(number: number) {
    const params = new URLSearchParams();
    if (tab) params.set("muc", tab);
    if (tab === "binh-luan") params.set("trangthai", status);
    if (number > 1) params.set("trang", String(number));
    return "/quan-tri/kiem-duyet" + (params.size ? "?" + params : "");
  }

  return <>
    <AIReviewRefresh active={reviewing} />
    <div className="section-heading">
      <div className="admin-page-heading-copy">
        <h1>Kiểm duyệt cộng đồng</h1>
        <p className="dim">Duyệt bài viết, bản chỉnh sửa và bình luận trước khi hiển thị công khai trên Cộng đồng.</p>
      </div>
      <div className="product-actions">
        <Link className="button outline" href="/quan-tri/ai">Cấu hình AI</Link>
        <Link className="button" href={adminWritePostPath}>Viết bài Cộng đồng</Link>
      </div>
    </div>
    <nav className="filters" aria-label="Hàng chờ kiểm duyệt">
      {tabs.map(([key, label]) => <Link key={key} href={key ? "/quan-tri/kiem-duyet?muc=" + key : "/quan-tri/kiem-duyet"}
        className={"chip" + (tab === key ? " active" : "")}>{label}</Link>)}
    </nav>
    {tab === "binh-luan" ? <section className="admin-panel">
      <nav className="filters" aria-label="Trạng thái bình luận">
        {Object.entries(commentLabels).map(([key, label]) => <Link key={key} className={"chip" + (status === key ? " active" : "")}
          href={"/quan-tri/kiem-duyet?muc=binh-luan&trangthai=" + key}>{label}</Link>)}
      </nav>
      <div className="partner-posts">{shownComments.length ? shownComments.map((comment) => {
        const parent = commentPosts.get(comment.post_id);
        const parentContent = parent?.approved ?? parent?.pending;
        const latest = reviews.get(comment.id);
        const review = latest?.revision === (comment.revision ?? 0) ? latest : undefined;
        return <article key={comment.id} className="detail-panel">
          <div className="comment-moderation-header">
            <div>
              <strong>{comment.display_name}</strong> <span className="dim">{dateInVietnam(comment.created_at)}</span>
              {comment.parent_id && <span className="tag">Phản hồi bình luận</span>}
            </div>
            <Link className="inline-link" href={"/quan-tri/kiem-duyet/" + comment.post_id}>
              Bài gốc: {parentContent ? postLabel(parentContent) : "Mở bài liên quan"}
            </Link>
          </div>
          <p className="review-text">{comment.body}</p>
          <AIReviewResult review={review} detailed />
          {aiEnabled && comment.status === "pending" && review?.state !== "running" &&
            <AIReviewForm kind="comment" id={comment.id} revision={comment.revision ?? 0} retry={Boolean(review)} />}
          {comment.status !== "deleted" && <ModerateCommentForm comment={comment} />}
        </article>;
      }) : <p className="dim">Chưa có bình luận ở trạng thái này.</p>}</div>
    </section> : shownPosts.length ? <div className="table-wrap admin-mobile-list"><table role="table" aria-label="Danh sách bài Cộng đồng">
      <thead><tr><th scope="col">Bài viết</th><th scope="col">Tác giả</th><th scope="col">Chủ đề</th><th scope="col">Trạng thái</th><th scope="col">Cập nhật</th></tr></thead>
      <tbody role="rowgroup">{shownPosts.map((post) => {
        const content = post.pending ?? post.approved;
        return <tr key={post.id} role="row">
          <td role="cell" className="admin-mobile-primary"><Link className="inline-link"
            href={adminDetailHref("/quan-tri/kiem-duyet/" + post.id, queueUrl(page))}>{content ? postLabel(content) : post.slug}</Link>
            {content?.title && content.body && <p className="dim moderation-excerpt">{postExcerpt(content.body, 100)}</p>}
            {content && <div className="filters moderation-media">
              {content.images.length > 0 && <span className="tag">{content.images.length} ảnh</span>}
              {(content.video_file || content.video) && <span className="tag">Video</span>}
            </div>}</td>
          <td role="cell" data-label="Tác giả">{post.admin_author_id ? "Organic Green · Bài chính thức" :
            content?.ai_generated ? "Organic Green · Có AI hỗ trợ" : post.author_id ?
            <Link className="inline-link" href={`/quan-tri/doi-tac/${post.author_id}`}>{authors.get(post.author_id) || "Đối tác"}</Link> : "—"}</td>
          <td role="cell" data-label="Chủ đề">{content ? topics[content.topic] : "—"}</td>
          <td role="cell" className="admin-mobile-actions" data-label="Trạng thái"><span className="tag">{reviewLabels[post.review_state]}{post.hidden ? " · Đã ẩn" : ""}{post.pinned ? " · Đã ghim" : ""}</span>
            {post.review_state !== "pending" || reviews.get(post.id)?.revision === post.revision ? <AIReviewResult review={reviews.get(post.id)} /> : null}</td>
          <td role="cell" data-label="Cập nhật">{dateInVietnam(post.updated_at)}</td>
        </tr>;
      })}</tbody>
    </table></div> : <div className="empty admin-panel"><p>Chưa có bài trong hàng chờ này.</p></div>}
    {(page > 1 || hasNext) && <nav className="filters pager admin-pager" aria-label="Trang kiểm duyệt">
      {page > 1 && <Link className="chip" href={queueUrl(page - 1)}>← Trang trước</Link>}
      <span className="og-page-count">Trang {page}</span>
      {hasNext && <Link className="chip" href={queueUrl(page + 1)}>Trang sau →</Link>}
    </nav>}
  </>;
}
