import type { Metadata } from "next";
import Link from "next/link";
import { PublicMasthead } from "@/components/public";
import { param, type Query } from "@/lib/catalog";
import { archiveDate, articleCategories, legacyArticlePath, legacyArticles, type ArticleCategory } from "@/lib/legacy-articles";

export const metadata: Metadata = {
  title: "Kiến thức và tin tức chăn nuôi",
  description: "Bài viết, tin doanh nghiệp và thông tin thị trường lưu trữ từ website Nam Thành Feed.",
  alternates: { canonical: "/kien-thuc" },
};

const pageSize = 12;

export default async function KnowledgePage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const raw = param(query, "muc");
  const category = Object.hasOwn(articleCategories, raw) ? raw as ArticleCategory : "";
  const articles = category ? legacyArticles.filter((item) => item.categories.includes(category)) : legacyArticles;
  const pages = Math.max(1, Math.ceil(articles.length / pageSize));
  const page = Math.min(pages, Math.max(1, Number.parseInt(param(query, "trang"), 10) || 1));
  const href = (section: string, number = 1) => {
    const filters = new URLSearchParams();
    if (section) filters.set("muc", section);
    if (number > 1) filters.set("trang", String(number));
    return `/kien-thuc${filters.size ? `?${filters}` : ""}`;
  };

  return <div className="og-public og-knowledge">
    <PublicMasthead title={<>Kiến thức và <em>tin tức</em></>} crumbs={[[null, "Kiến thức"]]}
      description="Kho bài viết về chăn nuôi, tin doanh nghiệp và dữ liệu thị trường theo ngày đăng trên Nam Thành Feed." />
    <section className="og-public-wrap og-public-section" aria-label="Kho bài viết Nam Thành Feed">
      <nav className="filters og-public-segments knowledge-filters" aria-label="Chuyên mục">
        {[["", "Tất cả"], ...Object.entries(articleCategories)].map(([key, label]) =>
          <Link key={key} className={`chip${category === key ? " active" : ""}`} href={href(key)}
            aria-current={category === key ? "true" : undefined}>{label}</Link>)}
      </nav>
      <p className="knowledge-result dim">{articles.length} bài viết</p>
      <div className="knowledge-grid">
        {articles.slice((page - 1) * pageSize, page * pageSize).map((article) => <article className="knowledge-card" key={article.slug}>
          <Link href={legacyArticlePath(article.slug)}>
            {article.image && <img src={article.image} alt="" width={640} height={420} loading="lazy" />}
            <div className="knowledge-card-copy">
              <time dateTime={article.date}>{archiveDate(article.date)}</time>
              <h2>{article.title}</h2>
              {article.excerpt && <p className="dim">{article.excerpt}</p>}
            </div>
          </Link>
        </article>)}
      </div>
      {pages > 1 && <nav className="filters pager knowledge-pager" aria-label="Trang bài viết">
        {page > 1 && <Link className="chip" href={href(category, page - 1)}>← Trang trước</Link>}
        <span className="dim">Trang {page}/{pages}</span>
        {page < pages && <Link className="chip" href={href(category, page + 1)}>Trang sau →</Link>}
      </nav>}
    </section>
  </div>;
}
