import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/public";
import { archiveDate, articleCategories, legacyArticle, legacyArticlePath, type ArticleCategory } from "@/lib/legacy-articles";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = legacyArticle((await params).slug);
  if (!article) return { title: "Không tìm thấy bài viết" };
  return { title: article.title, description: article.excerpt,
    alternates: { canonical: legacyArticlePath(article.slug) },
    openGraph: { type: "article", title: article.title, description: article.excerpt, publishedTime: article.date,
      images: article.image ? [article.image] : undefined } };
}

export default async function KnowledgeArticle({ params }: Props) {
  const article = legacyArticle((await params).slug);
  if (!article) notFound();
  return <article className="og-public og-knowledge">
    <div className="og-public-wrap og-public-section legacy-reading">
      <Breadcrumb items={[["/kien-thuc", "Kiến thức"], [null, "Bài viết"]]} />
      <header>
        <div className="filters legacy-topics">{article.categories.map((category) =>
          <Link key={category} className="chip" href={`/kien-thuc?muc=${category}`}>{articleCategories[category as ArticleCategory]}</Link>)}
          <time className="dim" dateTime={article.date}>{archiveDate(article.date)}</time></div>
        <h1>{article.title}</h1>
        {article.categories.includes("thong-tin-thi-truong") && <p className="legacy-note">Bản tin thị trường lưu theo ngày đăng.</p>}
        {article.categories.includes("tuyen-dung") && <p className="legacy-note">Tin tuyển dụng lưu trữ. Liên hệ Organic Green để xác nhận tình trạng tuyển dụng hiện tại.</p>}
      </header>
      {article.image && !article.body.includes(`src="${article.image}"`) &&
        <img className="legacy-cover" src={article.image} alt="" width={1000} height={660} />}
      <div className="legacy-body" dangerouslySetInnerHTML={{ __html: article.body }} />
      <p className="legacy-source">Nguồn <a href={article.source} rel="noopener noreferrer" target="_blank">Nam Thành Feed ↗</a></p>
    </div>
  </article>;
}
