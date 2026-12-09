import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WebsiteArticleForm } from "@/components/website-article-form";
import { WebsiteArticleStatusAction } from "@/components/website-article-status-action";
import { uuid } from "@/lib/data";
import { readWebsiteArticleForAdmin } from "@/lib/website-article-data";
import { websiteArticleStatuses } from "@/lib/website-article";

export const metadata: Metadata = { title: "Sửa bài viết website" };

export default async function EditWebsiteArticle({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ "da-luu"?: string }>;
}) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const article = await readWebsiteArticleForAdmin(id);
  if (!article) notFound();
  return <section className="admin-panel">
    <div className="section-heading"><h1>Sửa bài viết</h1><Link className="inline-link" href="/quan-tri/bai-viet">Về danh sách bài</Link></div>
    <div className="product-actions">
      <p className={`admin-status-badge admin-status-${article.status}`}>
        <span className="admin-status-dot" aria-hidden="true" />
        {websiteArticleStatuses[article.status]}
      </p>
      <WebsiteArticleStatusAction key={article.revision} article={article} />
    </div>
    {(await searchParams)["da-luu"] === "1" && <p className="form-message success-message" role="status">Đã lưu nháp.</p>}
    <WebsiteArticleForm key={article.id} id={article.id} article={article} />
  </section>;
}
