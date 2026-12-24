import Link from "next/link";
import { notFound } from "next/navigation";
import { ModerationDecisionPanels } from "@/components/ai-moderation-review-panel";
import { AIReviewForm } from "@/components/ai-review-form";
import { AIReviewRefresh } from "@/components/ai-review-refresh";
import { AIReviewResult } from "@/components/ai-review-result";
import { PostPhotos, PostVideo } from "@/components/community-view";
import { partnersForAdmin } from "@/lib/community-auth";
import { aiReviews } from "@/lib/ai-moderation";
import { moderationModeFor } from "@/lib/ai-config";
import { readAISettings } from "@/lib/ai-store";
import { communityPostForAdmin, communityPostsForAdmin } from "@/lib/community-data";
import { adminWritePostPath, postLabel, postPath, reviewLabels, topics, type PostContent } from "@/lib/community";
import { uuid } from "@/lib/data";
import { param, type Query } from "@/lib/catalog";
import { adminDetailHref, adminListReturn } from "@/lib/admin-list-links";

export const metadata = { title: "Duyệt bài Cộng đồng" };

function ReviewCopy({ id, content, label }: { id: string; content: PostContent; label: string }) {
  return <section className="detail-panel review-copy">
    <p className="kicker">{label}</p><h2>{postLabel(content)}</h2>
    <span className="tag">{topics[content.topic]}</span>
    {content.body && <p className="post-body">{content.body}</p>}
    <PostPhotos id={id} content={content} eager /><PostVideo id={id} content={content} preview />
  </section>;
}

export default async function ReviewPost({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const [post, reviews, ai, pendingQueue] = await Promise.all([
    communityPostForAdmin(id),
    aiReviews("post", [id]).catch(() => new Map()),
    readAISettings().catch(() => null),
    communityPostsForAdmin("pending", 0, 5).catch(() => []),
  ]);
  if (!post) notFound();
  const official = Boolean(post.admin_author_id);
  const authorList = !official && post.author_id && post.author_id !== "organic-green-ai" ? await partnersForAdmin([post.author_id]).catch(() => []) : [];
  const author = authorList[0];
  const nextPending = pendingQueue.find((item) => item.id !== post.id);
  const query = await searchParams;
  const back = adminListReturn(param(query, "ve"), "/quan-tri/kiem-duyet");
  const generated = Boolean((post.pending ?? post.approved)?.ai_generated);
  const latest = reviews.get(id);
  const review = post.review_state !== "pending" || latest?.revision === post.revision ? latest : undefined;
  return <>
    <div className="section-heading">
      <Link href={back} className="inline-link">← Kiểm duyệt cộng đồng</Link>
      {nextPending && <Link href={adminDetailHref(`/quan-tri/kiem-duyet/${nextPending.id}`, back)} className="button outline">Bài chờ tiếp theo →</Link>}
    </div>
    <h1>Duyệt bài viết</h1>
    <p className="dim">{official ? "Organic Green · Bài chính thức" : generated ? "Organic Green · Có AI hỗ trợ" :
      author?.display_name || "Đối tác"} · {reviewLabels[post.review_state]}{post.hidden ? " · Đã ẩn" : ""}</p>
    {param(query, "da-luu") === "1" &&
      <p className="form-message success-message" role="status">{post.revision === 1 ? "Đã đăng bài công khai." : "Đã lưu thay đổi."}</p>}
    <div className="product-actions">
      {official && post.approved && post.review_state !== "deleted" &&
        <Link href={`${adminWritePostPath}?bai=${post.id}`} className="button outline">Sửa bài chính thức</Link>}
      {post.approved && !post.hidden && post.review_state !== "deleted" &&
        <Link href={postPath(post.slug)} target="_blank" rel="noopener noreferrer" className="inline-link">Xem bài công khai ↗</Link>}
    </div>
    <div className={"review-layout" + (post.pending && post.approved ? " compare" : "")}>
      {post.pending && <ReviewCopy id={id} content={post.pending} label="Bản gửi duyệt" />}
      {post.approved && <ReviewCopy id={id} content={post.approved} label="Bản đã duyệt" />}
    </div>
    {post.review_reason && <p className="form-message warning-message review-reason"><strong>Lý do cần sửa:</strong> {post.review_reason}</p>}
    {(review || (post.review_state === "pending" && moderationModeFor(ai, "post") !== "off")) && <section className="detail-panel admin-panel">
      <h2>Kiểm tra bằng AI</h2>
      <AIReviewRefresh active={review?.state === "running" && post.review_state === "pending"} />
      <AIReviewResult review={review} detailed />
      {!review && <p className="dim">Chưa có lượt kiểm tra AI cho bản này.</p>}
      {post.review_state === "pending" && moderationModeFor(ai, "post") !== "off" && review?.state !== "running" &&
        <AIReviewForm id={id} kind="post" revision={post.revision} retry={Boolean(review)} />}
    </section>}
    <ModerationDecisionPanels post={post} />
  </>;
}
