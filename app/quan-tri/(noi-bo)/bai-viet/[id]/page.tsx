import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WebsiteArticleForm } from "@/components/website-article-form";
import { WebsiteArticleDeleteAction, WebsiteArticleStatusAction } from "@/components/website-article-status-action";
import { uuid } from "@/lib/data";
import { readWebsiteArticleForAdmin } from "@/lib/website-article-data";
import { websiteArticlePath, websiteArticleStatuses } from "@/lib/website-article";
import { adminListReturn } from "@/lib/admin-list-links";
import { param, type Query } from "@/lib/catalog";

export const metadata: Metadata = { title: "Sửa bài viết website" };

export default async function EditWebsiteArticle({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<Query>;
}) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const [article, query] = await Promise.all([readWebsiteArticleForAdmin(id), searchParams]);
  if (!article) notFound();
  const savedFlag = query["da-luu"];
  const back = adminListReturn(param(query, "ve"), "/quan-tri/bai-viet");
  return <section className="admin-panel">
    <div className="section-heading"><h1>Sửa bài viết</h1><Link className="inline-link" href={back}>← Về danh sách bài</Link></div>
    <div className="product-actions">
      <p className={`admin-status-badge admin-status-${article.status}`}>
        <span className="admin-status-dot" aria-hidden="true" />
        {websiteArticleStatuses[article.status]}
      </p>
      {article.status === "published" && (
        <Link className="inline-link" href={websiteArticlePath(article.slug)} target="_blank" rel="noopener noreferrer">
          Xem bài công khai ↗
        </Link>
      )}
      <WebsiteArticleStatusAction key={article.revision} article={article} />
      <WebsiteArticleDeleteAction key={`del-${article.revision}`} article={article} />
    </div>
    {savedFlag === "xuat-ban" && <p className="form-message success-message" role="status">Đã lưu và xuất bản bài viết lên website.</p>}
    {savedFlag === "1" && <p className="form-message success-message" role="status">Đã lưu nháp.</p>}
    <WebsiteArticleForm key={article.id} id={article.id} article={article} listHref={back} />
  </section>;
}
