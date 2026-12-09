import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostEditor } from "@/components/community-post-editor";
import { PublicMasthead } from "@/components/public";
import { requirePartner } from "@/lib/community-auth";
import { partnerPost } from "@/lib/community-data";
import { param, type Query } from "@/lib/catalog";
import { uuid } from "@/lib/data";

export const metadata: Metadata = { title: "Viết bài cộng đồng", robots: { index: false, follow: false } };

export default async function WritePost({ searchParams }: { searchParams: Promise<Query> }) {
  const partner = await requirePartner();
  const id = param(await searchParams, "bai");
  if (id && !uuid.test(id)) notFound();
  const post = id ? await partnerPost(partner.user_id, id) : null;
  if (id && !post) notFound();
  return <div className="og-public og-write">
    <PublicMasthead title={post ? "Sửa bài viết" : "Viết bài"}
      crumbs={[["/cong-dong", "Cộng đồng"], ["/cong-dong/bai-cua-toi", "Bài viết của tôi"], [null, post ? "Sửa bài" : "Viết bài"]]}
      description="Bài sẽ hiển thị trên Nhật ký trang trại sau khi được duyệt." />
    <div className="og-public-wrap og-public-section">
      <section className="detail-panel community-editor">
        {post?.review_state === "pending" ? <><p>Bài đang chờ duyệt. Bạn có thể sửa khi quản trị trả bài.</p>
          <Link className="inline-link error-return" href="/cong-dong/bai-cua-toi">← Bài viết của tôi</Link></>
          : <>
            {post?.review_reason && <p className="review-reason">{post.review_reason}</p>}
            <PostEditor key={post?.id ?? "new"} id={post?.id || randomUUID()} revision={post?.revision || 0} initial={post?.pending ?? post?.approved ?? null} />
          </>}
      </section>
    </div>
  </div>;
}
