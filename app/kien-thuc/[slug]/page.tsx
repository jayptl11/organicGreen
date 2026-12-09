import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Breadcrumb } from "@/components/public";
import { articleCategoryUrl } from "@/lib/article-categories";
import { archiveDate, articleCategories, formatArticleTitle, legacyArticle, legacyArticlePath, type ArticleCategory } from "@/lib/legacy-articles";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = legacyArticle((await params).slug);
  if (!article) return { title: "Không tìm thấy bài viết" };
  const title = formatArticleTitle(article.title);
  return { title, description: article.excerpt,
    alternates: { canonical: legacyArticlePath(article.slug) },
    openGraph: { type: "article", title, description: article.excerpt, publishedTime: article.date,
      images: article.image ? [article.image] : undefined } };
}

export default async function KnowledgeArticle({ params }: Props) {
  const article = legacyArticle((await params).slug);
  if (!article) notFound();
  const bodyImageCount = article.body.match(/<img\b/gi)?.length ?? 0;
  const likelyDuplicateSingleBanner = bodyImageCount === 1 && article.body.length < 1800;
  const showCover = Boolean(article.image && !article.body.includes(`src="${article.image}"`) && !likelyDuplicateSingleBanner);

  return <article className="og-public og-knowledge">
    <div className="og-public-wrap og-public-section legacy-reading">
      <Breadcrumb items={[["/kien-thuc", "Kiến thức"], [null, "Bài viết"]]} />
      <div className="legacy-article-card">
        <header>
          <div className="filters legacy-topics">{article.categories.filter((category): category is ArticleCategory =>
            category !== "tin-tuc" && Object.hasOwn(articleCategories, category)).map((category) =>
            <Link key={category} className="chip" href={articleCategoryUrl(category)}>{articleCategories[category]}</Link>)}
            <time className="dim" dateTime={article.date}>{archiveDate(article.date)}</time></div>
          <h1>{formatArticleTitle(article.title)}</h1>
          {article.categories.includes("thong-tin-thi-truong") && <p className="legacy-note">Bản tin thị trường lưu theo ngày đăng.</p>}
          {article.categories.includes("tuyen-dung") && <p className="legacy-note">Tin tuyển dụng lưu trữ. Liên hệ Organic Green để xác nhận tình trạng tuyển dụng hiện tại.</p>}
        </header>
        {showCover && <img className="legacy-cover" src={article.image} alt="" width={1000} height={660} />}
        <div className="legacy-body" dangerouslySetInnerHTML={{ __html: article.body }} />
        <p className="legacy-source">Nguồn: Kho lưu trữ Nam Thành Feed</p>
      </div>
      <section className="legacy-cta-box" aria-label="Hỗ trợ chăn nuôi">
        <div>
          <h2>Cần tư vấn thức ăn cho đàn nuôi?</h2>
          <p className="dim">Đội ngũ kỹ thuật Organic Green hỗ trợ chọn dòng sản phẩm phù hợp theo từng giai đoạn nuôi.</p>
        </div>
        <div className="product-actions">
          <Link className="button outline" href="/san-pham">Xem sản phẩm</Link>
          <Link className="button" href="/lien-he#nhan-tu-van">Nhận tư vấn <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </section>
    </div>
  </article>;
}
