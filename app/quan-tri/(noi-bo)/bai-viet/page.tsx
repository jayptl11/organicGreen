import type { Metadata } from "next";
import Link from "next/link";
import { WebsiteArticleStatusAction } from "@/components/website-article-status-action";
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

  return <>
    <div className="section-heading"><h1>Bài viết website</h1><Link className="button" href={`${root}/them`}>Thêm bài viết</Link></div>
    <form className="catalog-filter admin-filter" action={root}>
      <label className="field">Chuyên mục<select name="chuyen-muc" defaultValue={category ?? ""}>
        <option value="">Mọi chuyên mục</option>{Object.entries(websiteCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="field">Trạng thái<select name="trangthai" defaultValue={status ?? ""}>
        <option value="">Mọi trạng thái</option>{Object.entries(websiteArticleStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="field search-field">Tiêu đề<input type="search" name="q" defaultValue={search} maxLength={160} /></label>
      <button className="button" type="submit">Lọc bài</button>
    </form>
    <p className="dim" role="status">{count} bài viết</p>
    {rows.length ? <div className="table-wrap"><table>
      <thead><tr><th scope="col">Bài viết</th><th scope="col">Chuyên mục</th><th scope="col">Trạng thái</th><th scope="col">Cập nhật</th><th scope="col">Thao tác</th></tr></thead>
      <tbody>{rows.map(article => <tr key={article.id}>
        <td><Link className="inline-link" href={`${root}/${article.id}`}>{article.title}</Link></td>
        <td>{websiteCategories[article.category]}</td><td><span className="tag">{websiteArticleStatuses[article.status]}</span></td>
        <td>{dateInVietnam(article.updated_at)}</td>
        <td><div className="website-article-row-actions">
          <Link className="inline-link" href={`${root}/${article.id}`}>Sửa</Link>
          <Link className="inline-link" href={`${root}/${article.id}/xem-truoc`}>Xem trước</Link>
          {article.status === "published" && <Link className="inline-link" href={websiteArticlePath(article.slug)}>Xem bài công khai</Link>}
          <WebsiteArticleStatusAction key={article.revision} article={{ id: article.id, status: article.status, revision: article.revision }} />
        </div></td>
      </tr>)}</tbody>
    </table></div> : <div className="empty"><p>Chưa có bài viết phù hợp.</p></div>}
    {(page > 1 || page < pages) && <nav className="pager filters" aria-label="Trang bài viết quản trị">
      {page > 1 && <Link className="chip" href={pageUrl(Math.min(pages, page - 1))}>← Trang trước</Link>}
      {page < pages && <Link className="chip" href={pageUrl(page + 1)}>Trang sau →</Link>}
    </nav>}
  </>;
}
