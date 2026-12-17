import Link from "next/link";
import { notFound } from "next/navigation";
import { AIReviewForm } from "@/components/ai-review-form";
import { AIReviewResult } from "@/components/ai-review-result";
import { AIReviewEditor } from "@/components/ai-post-settings";
import { ModeratePostForm } from "@/components/community-forms";
import { PostPhotos, PostVideo } from "@/components/community-view";
import { partnersForAdmin } from "@/lib/community-auth";
import { aiReviews } from "@/lib/ai-moderation";
import { readAISettings } from "@/lib/ai-store";
import { communityPostForAdmin } from "@/lib/community-data";
import { postLabel, postPath, reviewLabels, topics, type PostContent } from "@/lib/community";
import { uuid } from "@/lib/data";

function ReviewCopy({ id, content, label }: { id: string; content: PostContent; label: string }) {
  return <section className="detail-panel review-copy">
    <p className="kicker">{label}</p><h2>{postLabel(content)}</h2>
    <span className="tag">{topics[content.topic]}</span>
    {content.body && <p className="post-body">{content.body}</p>}
    <PostPhotos id={id} content={content} /><PostVideo id={id} content={content} preview />
  </section>;
}

export default async function ReviewPost({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const [post, partners, reviews, ai] = await Promise.all([communityPostForAdmin(id), partnersForAdmin(),
    aiReviews("post", [id]).catch(() => new Map()), readAISettings().catch(() => null)]);
  if (!post) notFound();
  const author = partners.find((partner) => partner.user_id === post.author_id);
  const generated = Boolean((post.pending ?? post.approved)?.ai_generated);
  const latest = reviews.get(id);
  const review = post.review_state !== "pending" || latest?.revision === post.revision ? latest : undefined;
  return <>
    <Link href="/quan-tri/kiem-duyet" className="inline-link">← Kiểm duyệt cộng đồng</Link>
    <h1>Duyệt bài viết</h1>
    <p className="dim">{generated ? "Organic Green · Có AI hỗ trợ" : author?.display_name || "Đối tác"} · {reviewLabels[post.review_state]}{post.hidden ? " · Đã ẩn" : ""}</p>
    {post.approved && !post.hidden && post.review_state !== "deleted" &&
      <Link href={postPath(post.slug)} className="inline-link">Xem bài công khai ↗</Link>}
    <div className={"review-layout" + (post.pending && post.approved ? " compare" : "")}>
      {post.pending && <ReviewCopy id={id} content={post.pending} label="Bản gửi duyệt" />}
      {post.approved && <ReviewCopy id={id} content={post.approved} label="Bản đã duyệt" />}
    </div>
    {post.review_reason && <p className="review-reason">Lý do cần sửa: {post.review_reason}</p>}
    {post.pending?.ai_generated && ["pending", "changes"].includes(post.review_state) && <section className="detail-panel admin-panel">
      <h2>Sửa bài AI chờ duyệt</h2>
      <AIReviewEditor key={post.revision} id={post.id} revision={post.revision} content={post.pending} />
    </section>}
    {(review || (post.review_state === "pending" && ai && ai.moderation_mode !== "off")) && <section className="detail-panel admin-panel">
      <h2>Kiểm tra bằng AI</h2>
      <AIReviewResult review={review} detailed />
      {post.review_state === "pending" && ai && ai.moderation_mode !== "off" && review?.state !== "running" &&
        <AIReviewForm id={id} kind="post" revision={post.revision} />}
    </section>}
    {post.review_state !== "deleted" && <section className="detail-panel admin-panel"><h2>Quyết định kiểm duyệt</h2>
      <ModeratePostForm post={post} />
    </section>}
  </>;
}
