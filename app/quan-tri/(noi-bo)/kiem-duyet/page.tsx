import type { Metadata } from "next";
import Link from "next/link";
import { AIReviewForm } from "@/components/ai-review-form";
import { AIReviewResult } from "@/components/ai-review-result";
import { ModerateCommentForm } from "@/components/community-forms";
import { commentsForAdmin, communityPostsForAdmin } from "@/lib/community-data";
import { partnersForAdmin } from "@/lib/community-auth";
import { requireAdmin } from "@/lib/auth";
import { aiReviews } from "@/lib/ai-moderation";
import { readAISettings } from "@/lib/ai-store";
import { dateInVietnam, param, type Query } from "@/lib/catalog";
import { commentLabels, postExcerpt, postLabel, reviewLabels, topics, type CommentStatus } from "@/lib/community";

export const metadata: Metadata = { title: "Kiểm duyệt cộng đồng" };
const tabs = [["", "Bài chờ duyệt"], ["tat-ca", "Tất cả bài"], ["binh-luan", "Bình luận"]];

export default async function ModerationQueue({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const tab = param(query, "muc");
  const rawStatus = param(query, "trangthai");
  const status = (Object.hasOwn(commentLabels, rawStatus) ? rawStatus : "pending") as CommentStatus;
  const pageSize = 25;
  const page = Math.max(1, Math.min(10000, Number.parseInt(param(query, "trang"), 10) || 1));
  const offset = (page - 1) * pageSize;
  const [posts, comments, ai] = await Promise.all([
    tab === "binh-luan" ? [] : communityPostsForAdmin(tab === "tat-ca" ? "all" : "pending", offset, pageSize + 1),
    tab === "binh-luan" ? commentsForAdmin(status, offset, pageSize + 1) : [],
    readAISettings().catch(() => null),
  ]);
  const authorIds = [...new Set(posts.slice(0, pageSize).map(({ author_id }) => author_id).filter((id): id is string => Boolean(id && id !== "organic-green-ai")))];
  const [partners, reviews] = await Promise.all([
    authorIds.length ? partnersForAdmin(authorIds) : [],
    aiReviews(tab === "binh-luan" ? "comment" : "post", (tab === "binh-luan" ? comments : posts).slice(0, pageSize).map(({ id }) => id)).catch(() => new Map()),
  ]);
  const authors = new Map(partners.map((partner) => [partner.user_id, partner.display_name]));
  const aiEnabled = Boolean(ai && ai.moderation_mode !== "off");
  const hasNext = posts.length > pageSize || comments.length > pageSize;
  function queueUrl(number: number) {
    const params = new URLSearchParams();
    if (tab) params.set("muc", tab);
    if (tab === "binh-luan") params.set("trangthai", status);
    if (number > 1) params.set("trang", String(number));
    return "/quan-tri/kiem-duyet" + (params.size ? "?" + params : "");
  }
  return <>
    <div className="section-heading"><h1>Kiểm duyệt cộng đồng</h1><Link className="inline-link" href="/quan-tri/ai">Cấu hình AI</Link></div>
    <nav className="filters" aria-label="Hàng chờ kiểm duyệt">
      {tabs.map(([key, label]) => <Link key={key} href={key ? "/quan-tri/kiem-duyet?muc=" + key : "/quan-tri/kiem-duyet"}
        className={"chip" + (tab === key ? " active" : "")}>{label}</Link>)}
    </nav>
    {tab === "binh-luan" ? <section className="admin-panel">
      <nav className="filters" aria-label="Trạng thái bình luận">
        {Object.entries(commentLabels).map(([key, label]) => <Link key={key} className={"chip" + (status === key ? " active" : "")}
          href={"/quan-tri/kiem-duyet?muc=binh-luan&trangthai=" + key}>{label}</Link>)}
      </nav>
      <div className="partner-posts">{comments.length ? comments.slice(0, pageSize).map((comment) => <article key={comment.id} className="detail-panel">
        <strong>{comment.display_name}</strong> <span className="dim">{dateInVietnam(comment.created_at)}</span>
        <p className="review-text">{comment.body}</p>
        <AIReviewResult review={reviews.get(comment.id)} detailed />
        {aiEnabled && comment.status === "pending" && reviews.get(comment.id)?.state !== "running" && <AIReviewForm kind="comment" id={comment.id} revision={0} />}
        <Link className="inline-link" href={"/quan-tri/kiem-duyet/" + comment.post_id}>Mở bài liên quan ↗</Link>
        {comment.status !== "deleted" && <ModerateCommentForm comment={comment} />}
      </article>) : <p className="dim">Chưa có bình luận ở trạng thái này.</p>}</div>
    </section> : posts.length ? <div className="table-wrap"><table>
      <thead><tr><th scope="col">Bài viết</th><th scope="col">Tác giả</th><th scope="col">Chủ đề</th><th scope="col">Trạng thái</th><th scope="col">Cập nhật</th></tr></thead>
      <tbody>{posts.slice(0, pageSize).map((post) => {
        const content = post.pending ?? post.approved;
        return <tr key={post.id}>
          <td><Link className="inline-link" href={"/quan-tri/kiem-duyet/" + post.id}>{content ? postLabel(content) : post.slug}</Link>
            {content?.title && content.body && <p className="dim moderation-excerpt">{postExcerpt(content.body, 100)}</p>}
            {content && <div className="filters moderation-media">
              {content.images.length > 0 && <span className="tag">{content.images.length} ảnh</span>}
              {(content.video_file || content.video) && <span className="tag">Video</span>}
            </div>}</td>
          <td>{content?.ai_generated ? "Organic Green · Có AI hỗ trợ" : post.author_id ?
            <Link className="inline-link" href={`/quan-tri/doi-tac/${post.author_id}`}>{authors.get(post.author_id) || "Đối tác"}</Link> : "—"}</td>
          <td>{content ? topics[content.topic] : "—"}</td>
          <td><span className="tag">{reviewLabels[post.review_state]}{post.hidden ? " · Đã ẩn" : ""}{post.pinned ? " · Đã ghim" : ""}</span>
            {post.review_state !== "pending" || reviews.get(post.id)?.revision === post.revision ? <AIReviewResult review={reviews.get(post.id)} /> : null}</td>
          <td>{dateInVietnam(post.updated_at)}</td>
        </tr>;
      })}</tbody>
    </table></div> : <div className="empty admin-panel"><p>Chưa có bài trong hàng chờ này.</p></div>}
    {(page > 1 || hasNext) && <nav className="filters pager" aria-label="Trang kiểm duyệt">
      {page > 1 && <Link className="chip" href={queueUrl(page - 1)}>← Trang trước</Link>}
      {hasNext && <Link className="chip" href={queueUrl(page + 1)}>Trang sau →</Link>}
    </nav>}
  </>;
}
