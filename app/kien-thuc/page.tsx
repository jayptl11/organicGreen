import type { Metadata } from "next";
import Link from "next/link";
import { permanentRedirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { PublicMasthead } from "@/components/public";
import { param, type Query } from "@/lib/catalog";
import { articleCategories, articleCategoryUrl, type ArticleCategory } from "@/lib/article-categories";
import { archiveDate, formatArticleTitle, legacyArticlePath, legacyArticlesIn } from "@/lib/legacy-articles";

export const metadata: Metadata = {
  title: "Kiến thức và tin tức chăn nuôi",
  description: "Bài viết, tin doanh nghiệp và thông tin thị trường lưu trữ từ website Nam Thành Feed.",
  alternates: { canonical: "/kien-thuc" },
};

const pageSize = 12;

export default async function KnowledgePage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const raw = param(query, "muc");
  if (raw === "tin-tuc") permanentRedirect(articleCategoryUrl("kien-thuc"));
  const category: ArticleCategory = Object.hasOwn(articleCategories, raw) ? raw as ArticleCategory : "kien-thuc";
  const articles = legacyArticlesIn(category);
  const pages = Math.max(1, Math.ceil(articles.length / pageSize));
  const page = Math.min(pages, Math.max(1, Number.parseInt(param(query, "trang"), 10) || 1));
  return <div className="og-public og-knowledge">
    <PublicMasthead title={category === "kien-thuc" ? <>Kiến thức <em>chăn nuôi</em></> : articleCategories[category]} crumbs={[[null, "Kiến thức"]]}
      description="Kinh nghiệm chăm sóc vật nuôi, tin hoạt động doanh nghiệp và cập nhật thị trường chăn nuôi." />
    <section className="og-public-wrap og-public-section" aria-label="Kho bài viết Nam Thành Feed">
      <p className="knowledge-result dim">{articles.length} bài viết</p>
      <div className="knowledge-grid">
        {articles.slice((page - 1) * pageSize, page * pageSize).map((article) => {
          const primaryCategory = article.categories.find(key => key !== "tin-tuc" && Object.hasOwn(articleCategories, key)) as ArticleCategory | undefined;
          return <article className="knowledge-card" key={article.slug}>
            <Link href={legacyArticlePath(article.slug)}>
              {article.image && <div className="knowledge-card-media"><img src={article.image} alt="" width={640} height={420} loading="lazy" /></div>}
              <div className="knowledge-card-copy">
                <div className="knowledge-card-meta">
                  {primaryCategory && articleCategories[primaryCategory] && <span className="tag">{articleCategories[primaryCategory]}</span>}
                  <time dateTime={article.date}>{archiveDate(article.date)}</time>
                </div>
                <h2>{formatArticleTitle(article.title)}</h2>
                {article.excerpt && <p className="dim">{article.excerpt}</p>}
                <span className="knowledge-card-more">Đọc bài viết <ArrowRight size={15} aria-hidden="true" /></span>
              </div>
            </Link>
          </article>;
        })}
      </div>
      {pages > 1 && <nav className="filters pager knowledge-pager" aria-label="Trang bài viết">
        {page > 1 && <Link className="chip" href={articleCategoryUrl(category, page - 1)}>← Trang trước</Link>}
        <span className="og-page-count">Trang {page}/{pages}</span>
        {page < pages && <Link className="chip" href={articleCategoryUrl(category, page + 1)}>Trang sau →</Link>}
      </nav>}
    </section>
  </div>;
}
