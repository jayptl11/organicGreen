import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink, Eye, FileText, Pencil, Plus, RotateCcw } from "lucide-react";
import { WebsiteArticleStatusAction } from "@/components/website-article-status-action";
import { AdminFilterForm } from "@/components/admin-navigation";
import { adminDetailHref } from "@/lib/admin-list-links";
import { dateInVietnam, param, type Query } from "@/lib/catalog";
import { listWebsiteArticlesForAdmin } from "@/lib/website-article-data";
import { websiteArticlePath, websiteArticleStatuses, websiteCategories, type WebsiteArticleStatus, type WebsiteCategory } from "@/lib/website-article";

export const metadata: Metadata = { title: "Bài viết website" };
const root = "/quan-tri/bai-viet";

export default async function AdminWebsiteArticles({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const rawCategory = param(query, "chuyen-muc"), rawStatus = param(query, "trangthai");
  const category = Object.hasOwn(websiteCategories, rawCategory) ? rawCategory as WebsiteCategory : undefined;
  const status = Object.hasOwn(websiteArticleStatuses, rawStatus) ? rawStatus as WebsiteArticleStatus : undefined;
  const search = param(query, "q");
  const page = Math.max(1, Math.min(10000, Number.parseInt(param(query, "trang"), 10) || 1));
  const size = 20;
  const { rows, count } = await listWebsiteArticlesForAdmin({ category, status, search, offset: (page - 1) * size, limit: size });
  const pages = Math.max(1, Math.ceil(count / size));

  const pageUrl = (num: number) => {
    const values = new URLSearchParams();
    if (category) values.set("chuyen-muc", category);
    if (status) values.set("trangthai", status);
    if (search) values.set("q", search);
    if (num > 1) values.set("trang", String(num));
    return root + (values.size ? `?${values}` : "");
  };
  if (page > pages) redirect(pageUrl(pages));

  const hasFilters = Boolean(category || status || search);
  const startIndex = (page - 1) * size + 1;
  const endIndex = Math.min(count, (page - 1) * size + rows.length);

  return <>
    <div className="section-heading">
      <div className="admin-page-heading-copy">
        <div className="admin-heading-title-row">
          <h1>Bài viết website</h1>
          <span className="admin-count-pill" role="status">{count} bài viết</span>
        </div>
        <p className="dim">Quản lý tin thị trường, kiến thức chăn nuôi và tin tuyển dụng hiển thị trên website.</p>
      </div>
      <Link className="button" href={adminDetailHref(`${root}/them`, pageUrl(page))}>
        <Plus size={17} strokeWidth={2.2} aria-hidden="true" />
        Thêm bài viết
      </Link>
    </div>

    {param(query, "da-xoa") === "1" && <p className="form-message success-message" role="status">Đã xóa bài viết.</p>}

    <AdminFilterForm key={pageUrl(1)} className="catalog-filter admin-filter" action={root}>
      <label className="field">Chuyên mục<select name="chuyen-muc" defaultValue={category ?? ""}>
        <option value="">Mọi chuyên mục</option>{Object.entries(websiteCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="field">Trạng thái<select name="trangthai" defaultValue={status ?? ""}>
        <option value="">Mọi trạng thái</option>{Object.entries(websiteArticleStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="field search-field">Tiêu đề<input type="search" name="q" defaultValue={search} placeholder="Tìm theo tiêu đề bài viết…" maxLength={160} /></label>
      <button className="button" type="submit">Lọc bài</button>
    </AdminFilterForm>

    <div className="admin-list-meta">
      <p className="dim">
        {rows.length > 0
          ? <>Hiển thị <strong>{startIndex}–{endIndex}</strong> trong tổng số <strong>{count}</strong> bài viết</>
          : "Không có bài viết nào phù hợp"}
      </p>
      <div className="admin-list-meta-right">
        {hasFilters && <Link className="admin-reset-filter" href={root}>
          <RotateCcw size={14} aria-hidden="true" />
          Xóa bộ lọc
        </Link>}
        {pages > 1 && <span className="admin-page-indicator">Trang {page} / {pages}</span>}
      </div>
    </div>

    {rows.length ? <div className="admin-articles-list"><div className="table-wrap"><table className="admin-articles-table" role="table" aria-label="Danh sách bài viết website">
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col">Bài viết</th>
          <th role="columnheader" scope="col">Chuyên mục</th>
          <th role="columnheader" scope="col" className="admin-status-col">Trạng thái</th>
          <th role="columnheader" scope="col" className="admin-date-col">Cập nhật</th>
          <th role="columnheader" scope="col" className="admin-product-actions-cell">Thao tác</th>
        </tr>
      </thead>
      <tbody role="rowgroup">{rows.map(article => <tr key={article.id} role="row">
        <td className="admin-article-title-cell" role="cell">
          <Link className="admin-article-item" href={adminDetailHref(`${root}/${article.id}`, pageUrl(page))}>
            <span className="admin-article-thumb" aria-hidden="true">
              {article.image
                ? <img src={article.image} alt="" width={60} height={44} loading="lazy" />
                : <FileText size={18} strokeWidth={1.75} />}
            </span>
            <span className="admin-article-copy">
              <strong className="admin-article-title">{article.title}</strong>
              {article.excerpt && <span className="admin-article-excerpt">{article.excerpt}</span>}
            </span>
          </Link>
        </td>
        <td className="admin-category-cell" role="cell">
          <span className="admin-category-pill">{websiteCategories[article.category]}</span>
        </td>
        <td className="admin-status-col" role="cell">
          <span className={`admin-status-badge admin-status-${article.status}`}>
            <span className="admin-status-dot" aria-hidden="true" />
            {websiteArticleStatuses[article.status]}
          </span>
        </td>
        <td className="admin-date-col" role="cell">
          <span className="admin-article-mobile-date-label">Cập nhật </span>
          <time dateTime={article.updated_at}>{dateInVietnam(article.updated_at)}</time>
        </td>
        <td className="admin-product-actions-cell" role="cell">
          <div className="admin-product-actions admin-article-actions">
            <Link
              className="admin-product-icon"
              href={adminDetailHref(`${root}/${article.id}`, pageUrl(page))}
              title={`Sửa "${article.title}"`}
              aria-label={`Sửa "${article.title}"`}
            >
              <Pencil size={16} strokeWidth={1.85} aria-hidden="true" />
              <span>Sửa</span>
            </Link>
            <Link
              className="admin-product-icon"
              href={adminDetailHref(`${root}/${article.id}/xem-truoc`, pageUrl(page))}
              title={`Xem trước "${article.title}"`}
              aria-label={`Xem trước "${article.title}"`}
            >
              <Eye size={16} strokeWidth={1.85} aria-hidden="true" />
              <span>Xem trước</span>
            </Link>
            {article.status === "published" ? (
              <Link
                className="admin-product-icon admin-article-icon-public"
                href={websiteArticlePath(article.slug)}
                target="_blank"
                rel="noopener noreferrer"
                title={`Xem bài công khai "${article.title}"`}
                aria-label={`Xem bài công khai "${article.title}"`}
              >
                <ExternalLink size={15} strokeWidth={1.85} aria-hidden="true" />
                <span>Mở bài</span>
              </Link>
            ) : (
              <span className="admin-product-icon admin-article-icon-disabled" aria-hidden="true" title="Bài chưa xuất bản công khai">
                <ExternalLink size={15} strokeWidth={1.85} />
                <span>Mở bài</span>
              </span>
            )}
            <WebsiteArticleStatusAction
              key={article.revision}
              article={{ id: article.id, status: article.status, revision: article.revision }}
              variant="icon"
            />
          </div>
        </td>
      </tr>)}</tbody>
    </table></div></div> : <div className="empty"><p>Chưa có bài viết phù hợp.</p></div>}

    {(page > 1 || page < pages) && <nav className="pager filters admin-pager" aria-label="Trang bài viết quản trị">
      {page > 1 && <Link className="chip" href={pageUrl(page - 1)}>← Trang trước</Link>}
      <span className="og-page-count">Trang {page} / {pages}</span>
      {page < pages && <Link className="chip" href={pageUrl(page + 1)}>Trang sau →</Link>}
    </nav>}
  </>;
}
