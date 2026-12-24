import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostEditor } from "@/components/community-post-editor";
import { requireAdmin } from "@/lib/auth";
import { param, type Query } from "@/lib/catalog";
import { communityPostForAdmin } from "@/lib/community-data";
import { uuid } from "@/lib/data";

export const metadata: Metadata = { title: "Viết bài Cộng đồng" };

export default async function AdminWritePost({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const id = param(await searchParams, "bai");
  if (id && !uuid.test(id)) notFound();
  const post = id ? await communityPostForAdmin(id) : null;
  if (id && (!post?.admin_author_id || post.review_state === "deleted" || !post.approved)) notFound();
  return <>
    <Link className="inline-link" href={post ? `/quan-tri/kiem-duyet/${post.id}` : "/quan-tri/kiem-duyet?muc=tat-ca"}>
      ← {post ? "Về bài viết" : "Kiểm duyệt cộng đồng"}
    </Link>
    <div className="section-heading">
      <div className="admin-page-heading-copy">
        <h1>{post ? "Sửa bài Cộng đồng" : "Viết bài Cộng đồng"}</h1>
        <p className="dim">{post?.hidden ? "Bài sẽ vẫn ở trạng thái ẩn sau khi lưu." :
          "Bài hiển thị công khai dưới tên Organic Green."}</p>
      </div>
    </div>
    <section className="detail-panel admin-panel community-editor">
      <PostEditor key={post?.id ?? "official"} id={post?.id ?? randomUUID()}
        revision={post?.revision ?? 0} initial={post?.approved ?? null} official />
    </section>
  </>;
}
