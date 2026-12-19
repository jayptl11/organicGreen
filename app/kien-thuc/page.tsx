import type { Metadata } from "next";
import Link from "next/link";
import { permanentRedirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { PublicMasthead } from "@/components/public";
import { ShareButton } from "@/components/share-button";
import { param, type Query } from "@/lib/catalog";
import { articleCategoryUrl } from "@/lib/article-categories";
import { archiveDate, formatArticleTitle } from "@/lib/legacy-articles";
import { readPublishedWebsiteArticles } from "@/lib/website-article-data";
import { websiteArticlePageSize, websiteArticlePath, websiteCategories, type WebsiteCategory } from "@/lib/website-article";

export const metadata: Metadata = {
  title: "Kiến thức và tin tức chăn nuôi",
  description: "Kiến thức chăn nuôi, thông tin thị trường và tuyển dụng từ Organic Green.",
  alternates: { canonical: "/kien-thuc" },
};

export default async function KnowledgePage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const raw = param(query, "muc");
  if (raw === "tin-tuc") permanentRedirect(articleCategoryUrl("kien-thuc"));
  const category: WebsiteCategory = Object.hasOwn(websiteCategories, raw) ? raw as WebsiteCategory : "kien-thuc";
  const requestedPage = Math.max(1, Math.min(10000, Number.parseInt(param(query, "trang"), 10) || 1));
  const result = await readPublishedWebsiteArticles(category, requestedPage);
  const pages = Math.max(1, Math.ceil(result.count / websiteArticlePageSize));
  const page = Math.min(pages, requestedPage);
  const articles = page === requestedPage ? result.rows : (await readPublishedWebsiteArticles(category, page)).rows;
  return <div className="og-public og-knowledge">
    <PublicMasthead title={category === "kien-thuc" ? <>Kiến thức <em>chăn nuôi</em></> : websiteCategories[category]} crumbs={[[null, "Tin tức"]]}
      description="Kinh nghiệm chăm sóc vật nuôi, tin hoạt động doanh nghiệp và cập nhật thị trường chăn nuôi." />
    <section className="og-public-wrap og-public-section" aria-label="Bài viết website Organic Green">
      <nav className="filters qa-category-tabs" aria-label="Chuyên mục bài viết">
        {Object.entries(websiteCategories).map(([key, label]) => <Link key={key} className={`chip${key === category ? " active" : ""}`}
          href={articleCategoryUrl(key as WebsiteCategory)} aria-current={key === category ? "page" : undefined}>{label}</Link>)}
      </nav>
      <p className="knowledge-result dim">{result.count} bài viết</p>
      {articles.length ? <div className="knowledge-grid">
        {articles.map(article => <article className="knowledge-card" key={article.slug}>
            <Link href={websiteArticlePath(article.slug)}>
              {article.image && <div className="knowledge-card-media"><img src={article.image} alt="" width={640} height={420} loading="lazy" /></div>}
              <div className="knowledge-card-copy">
                <div className="knowledge-card-meta">
                  <span className="tag">{websiteCategories[article.category]}</span>
                  {article.published_at && <time dateTime={article.published_at}>{archiveDate(article.published_at.slice(0, 10))}</time>}
                </div>
                <h2>{article.legacy ? formatArticleTitle(article.title) : article.title}</h2>
                {article.excerpt && <p className="dim">{article.excerpt}</p>}
                <span className="knowledge-card-more">Đọc bài viết <ArrowRight size={15} aria-hidden="true" /></span>
              </div>
            </Link>
            <div className="knowledge-card-share"><ShareButton title={article.legacy ? formatArticleTitle(article.title) : article.title}
              publicUrl={websiteArticlePath(article.slug)} compact /></div>
          </article>)}
      </div> : <div className="empty"><p>Chưa có bài viết trong chuyên mục này.</p></div>}
      {pages > 1 && <nav className="filters pager knowledge-pager" aria-label="Trang bài viết">
        {page > 1 && <Link className="chip" href={articleCategoryUrl(category, page - 1)}>← Trang trước</Link>}
        <span className="og-page-count">Trang {page}/{pages}</span>
        {page < pages && <Link className="chip" href={articleCategoryUrl(category, page + 1)}>Trang sau →</Link>}
      </nav>}
    </section>
  </div>;
}
