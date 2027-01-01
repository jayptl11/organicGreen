import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { articleCategoryUrl } from "@/lib/article-categories";
import { archiveDate, formatArticleTitle } from "@/lib/legacy-articles";
import { websiteArticlePath, websiteCategories, type WebsiteArticle } from "@/lib/website-article";
import { sanitizeArticleHtml } from "@/lib/website-article-html.cjs";
import { Breadcrumb } from "./public-layout";
import { ConsultationLink } from "./consultation-dialog";
import { ShareButton } from "./share-button";

export function WebsiteArticleView({ article, shareable = false }: { article: WebsiteArticle; shareable?: boolean }) {
  const categoryUrl = articleCategoryUrl(article.category);
  const categoryName = websiteCategories[article.category];
  const title = article.legacy ? formatArticleTitle(article.title) : article.title;
  const body = sanitizeArticleHtml(article.body, article.id);
  const imageCount = article.legacy ? body.match(/<img\b/gi)?.length ?? 0 : 0;
  const duplicateArchiveBanner = article.legacy && imageCount === 1 && body.length < 1800;
  const showCover = article.image && !body.includes(`src="${article.image}"`) && !duplicateArchiveBanner;

  return <article className="og-public og-knowledge" data-chat-section={article.category}>
    <div className="og-public-wrap og-public-section legacy-reading">
      <Breadcrumb items={[[categoryUrl, categoryName], [null, "Bài viết"]]} />
      <div className="legacy-article-card">
        <header>
          <div className="filters legacy-topics">
            <Link className="chip" href={categoryUrl}>{categoryName}</Link>
            {article.published_at && <time className="dim" dateTime={article.published_at}>{archiveDate(article.published_at.slice(0, 10))}</time>}
          </div>
          <h1>{title}</h1>
          {shareable && <div className="legacy-share"><ShareButton title={title} publicUrl={websiteArticlePath(article.slug)} /></div>}
          {article.legacy && article.category === "thong-tin-thi-truong" && <p className="legacy-note">Bản tin thị trường lưu theo ngày đăng.</p>}
          {article.legacy && article.category === "tuyen-dung" && <p className="legacy-note">Tin tuyển dụng lưu trữ. Liên hệ Organic Green để xác nhận tình trạng tuyển dụng hiện tại.</p>}
        </header>
        {showCover && <img className="legacy-cover" src={article.image ?? ""} alt="" width={1000} height={660} />}
        <div className="legacy-body" dangerouslySetInnerHTML={{ __html: body }} />
        {article.legacy && <p className="legacy-source">Nguồn Kho lưu trữ Nam Thành Feed</p>}
      </div>
      <section className="legacy-cta-box" aria-label="Hỗ trợ chăn nuôi">
        <div>
          <h2>Cần tư vấn thức ăn cho đàn nuôi?</h2>
          <p className="dim">Đội ngũ kỹ thuật Organic Green hỗ trợ chọn dòng sản phẩm phù hợp theo từng giai đoạn nuôi.</p>
        </div>
        <div className="product-actions">
          <Link className="button outline" href="/san-pham">Xem sản phẩm</Link>
          <ConsultationLink className="button">Nhận tư vấn <ArrowRight size={16} aria-hidden="true" /></ConsultationLink>
        </div>
      </section>
    </div>
  </article>;
}
