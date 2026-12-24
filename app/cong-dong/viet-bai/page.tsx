import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DeleteOwnPostForm } from "@/components/community-forms";
import { PostEditor } from "@/components/community-post-editor";
import { PublicMasthead } from "@/components/public";
import { communityMemberSession, requirePartner } from "@/lib/community-auth";
import { partnerPost } from "@/lib/community-data";
import { param, type Query } from "@/lib/catalog";
import { uuid } from "@/lib/data";
import { adminWritePostPath } from "@/lib/community";

export const metadata: Metadata = { title: "Viết bài cộng đồng", robots: { index: false, follow: false } };

export default async function WritePost({ searchParams }: { searchParams: Promise<Query> }) {
  if ((await communityMemberSession())?.admin) redirect(adminWritePostPath);
  const partner = await requirePartner();
  const id = param(await searchParams, "bai");
  if (id && !uuid.test(id)) notFound();
  const post = id ? await partnerPost(partner.user_id, id) : null;
  if (id && !post) notFound();
  return <div className="og-public og-write">
    <PublicMasthead title={post ? "Sửa bài viết" : "Viết bài"}
      crumbs={[["/cong-dong", "Cộng đồng"], ["/cong-dong/bai-cua-toi", "Bài viết của tôi"], [null, post ? "Sửa bài" : "Viết bài"]]}
      description={post?.approved && !post.hidden
        ? "Bản đã đăng hiện tại vẫn hiển thị công khai trong lúc quản trị duyệt bản chỉnh sửa mới."
        : "Bài sẽ hiển thị trên Cộng đồng sau khi được duyệt."} />
    <div className="og-public-wrap og-public-section">
      <section className="detail-panel community-editor">
        {post?.review_state === "pending" ? <>
          <p>Bài đang chờ duyệt nên tạm thời chưa thể chỉnh sửa. Bạn có thể đợi duyệt xong hoặc rút bài nếu cần hủy gửi.</p>
          <div className="product-actions">
            <Link className="inline-link error-return" href="/cong-dong/bai-cua-toi">← Bài viết của tôi</Link>
            {!post.approved && <DeleteOwnPostForm id={post.id} revision={post.revision} pendingOnly />}
          </div>
        </> : <>
          {post?.review_reason && (
            <p className="form-message warning-message review-reason" role="status">
              <strong>Lý do cần sửa:</strong> {post.review_reason}
            </p>
          )}
          <PostEditor key={post?.id ?? "new"} id={post?.id || randomUUID()} revision={post?.revision || 0} initial={post?.pending ?? post?.approved ?? null} />
        </>}
      </section>
    </div>
  </div>;
}
