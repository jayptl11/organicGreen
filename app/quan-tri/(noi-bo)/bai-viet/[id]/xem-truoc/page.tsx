import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WebsiteArticleView } from "@/components/website-article-view";
import { uuid } from "@/lib/data";
import { readWebsiteArticleForAdmin } from "@/lib/website-article-data";
import { adminDetailHref, adminListReturn } from "@/lib/admin-list-links";
import { param, type Query } from "@/lib/catalog";

export const metadata: Metadata = { title: "Xem trước bài viết", robots: { index: false, follow: false } };

export default async function WebsiteArticlePreview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const article = await readWebsiteArticleForAdmin(id);
  if (!article) notFound();
  return <>
    <div className="section-heading">
      <p className="tag" role="status">Xem trước bản đã lưu</p>
      <Link className="inline-link" href={adminDetailHref(`/quan-tri/bai-viet/${id}`, adminListReturn(param(await searchParams, "ve"), "/quan-tri/bai-viet"))}>Về màn sửa bài</Link>
    </div>
    <WebsiteArticleView article={article} />
  </>;
}
