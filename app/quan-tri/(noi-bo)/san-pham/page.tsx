import type { Metadata } from "next";
import Link from "next/link";
import { Package, Plus, RotateCcw } from "lucide-react";
import { PublishAllDraftsButton } from "@/components/admin-forms";
import { AdminProductActions } from "@/components/admin-product-actions";
import { AdminFilterForm } from "@/components/admin-navigation";
import { adminDetailHref, productSaveNotice } from "@/lib/admin-list-links";
import { categories, param, productStatuses, type Query } from "@/lib/catalog";
import { productsCountForAdmin, productsForAdmin } from "@/lib/data";

export const metadata: Metadata = { title: "Quản lý sản phẩm" };

export default async function AdminProducts({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const category = param(query, "danhmuc");
  const status = param(query, "trangthai");
  const search = param(query, "q");
  const outcome = param(query, "thao-tac");
  const pageSize = 25;
  const page = Math.max(1, Math.min(10000, Number.parseInt(param(query, "trang"), 10) || 1));
  const [rows, totalCount, draftCount] = await Promise.all([
    productsForAdmin({ category, status, search, offset: (page - 1) * pageSize, limit: pageSize + 1 }),
    productsCountForAdmin({ category, status, search }).catch(() => null),
    productsCountForAdmin({ category: "", status: "draft", search: "" }).catch(() => 0),
  ]);
  const products = rows.slice(0, pageSize);
  const filters = { danhmuc: category, trangthai: status, q: search, trang: page > 1 ? String(page) : "" };
  const hasFilters = Boolean(category || status || search);
  const totalPages = totalCount !== null ? Math.max(1, Math.ceil(totalCount / pageSize)) : null;
  const saveNotice = productSaveNotice({
    saved: param(query, "da-luu"),
    savedStatus: param(query, "trang-thai-luu"),
    savedCode: param(query, "ma-luu"),
    visibleCodes: products.map((product) => product.code),
    hasFilters,
  });

  function pageUrl(number: number) {
    const params = new URLSearchParams(Object.entries({ ...filters, trang: number > 1 ? String(number) : "" }).filter(([, value]) => value));
    return "/quan-tri/san-pham" + (params.size ? "?" + params : "");
  }

  return <>
    <div className="section-heading">
      <div className="admin-page-heading-copy">
        <div className="admin-heading-title-row">
          <h1>Quản lý sản phẩm</h1>
          {totalCount !== null && <span className="admin-count-pill" role="status">{totalCount} sản phẩm</span>}
        </div>
      </div>
      <div className="product-actions">
        {draftCount && draftCount > 0 ? <PublishAllDraftsButton count={draftCount} /> : null}
        <Link className="button outline" href="/quan-tri/san-pham/nhap-excel">Nhập Excel</Link>
        <Link className="button" href={adminDetailHref("/quan-tri/san-pham/them", pageUrl(page))}><Plus size={16} strokeWidth={2.2} aria-hidden="true" /> Thêm sản phẩm</Link>
      </div>
    </div>
    {saveNotice && (
      <p className="form-message success-message" role="status">
        {saveNotice.message}
        {saveNotice.hiddenReason && <> {saveNotice.hiddenReason}</>}
        {saveNotice.findHref && saveNotice.findLabel && (
          <>{" "}<Link className="inline-link" href={saveNotice.findHref}>{saveNotice.findLabel}</Link></>
        )}
      </p>
    )}
    {outcome === "da-xoa" && <p className="form-message success-message" role="status">Đã xóa sản phẩm.</p>}
    <AdminFilterForm key={pageUrl(1)} className="catalog-filter admin-filter" action="/quan-tri/san-pham">
      <label className="field">Danh mục<select name="danhmuc" defaultValue={category}>
        <option value="">Tất cả</option>{Object.entries(categories).map(([key, value]) => <option key={key} value={key}>{value.name}</option>)}
      </select></label>
      <label className="field">Trạng thái<select name="trangthai" defaultValue={status}>
        <option value="">Tất cả</option>{Object.entries(productStatuses).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
      </select></label>
      <label className="field search-field">Tên hoặc mã<input type="search" name="q" defaultValue={search} placeholder="Nhập tên hoặc mã sản phẩm…" maxLength={160} /></label>
      <button className="button" type="submit">Lọc</button>
    </AdminFilterForm>
    <div className="admin-list-meta">
      <p className="dim">
        {products.length > 0
          ? totalCount !== null
            ? <>Hiển thị <strong>{(page - 1) * pageSize + 1}–{(page - 1) * pageSize + products.length}</strong> trong tổng số <strong>{totalCount}</strong> sản phẩm</>
            : <>Đang hiển thị <strong>{products.length}</strong> sản phẩm ở trang {page}</>
          : "Không có sản phẩm phù hợp"}
      </p>
      <div className="admin-list-meta-right">
        {hasFilters && <Link className="admin-reset-filter" href="/quan-tri/san-pham"><RotateCcw size={14} aria-hidden="true" /> Xóa bộ lọc</Link>}
        {totalPages && totalPages > 1 && <span className="admin-page-indicator">Trang {page} / {totalPages}</span>}
      </div>
    </div>
    {products.length ? <div className="table-wrap"><table className="admin-products-table">
      <thead><tr><th scope="col">Mã</th><th scope="col">Sản phẩm</th><th scope="col">Danh mục</th>
        <th scope="col">Trạng thái</th><th scope="col" className="admin-product-actions-cell">Thao tác</th></tr></thead>
      <tbody>{products.map((product) => <tr key={product.id}>
        <td data-label="Mã"><strong>{product.code}</strong></td>
        <td className="admin-product-name-cell">
          <Link className="admin-article-item" href={adminDetailHref("/quan-tri/san-pham/" + product.id, pageUrl(page))}>
            <span className="admin-article-thumb" aria-hidden="true">
              {product.image_url ? <img src={product.image_url} alt="" width={48} height={44} loading="lazy" /> : <Package size={18} strokeWidth={1.75} />}
            </span>
            <span className="admin-article-copy"><strong className="admin-article-title">{product.name}</strong></span>
          </Link>
        </td>
        <td data-label="Danh mục">{categories[product.category].name}</td>
        <td data-label="Trạng thái">
          <span className={`admin-status-badge admin-status-${product.status}`}>
            <span className="admin-status-dot" aria-hidden="true" />
            {productStatuses[product.status]}
          </span>
        </td>
        <td className="admin-product-actions-cell">
          <AdminProductActions product={{ id: product.id, slug: product.slug, code: product.code, status: product.status, updated_at: product.updated_at }}
            filters={filters} listHref={pageUrl(page)} />
        </td>
      </tr>)}</tbody>
    </table></div> : <div className="empty"><p>Chưa có sản phẩm phù hợp.</p></div>}
    {(page > 1 || rows.length > pageSize) && <nav className="filters pager admin-pager" aria-label="Trang sản phẩm quản trị">
      {page > 1 && <Link className="chip" href={pageUrl(page - 1)}>← Trang trước</Link>}
      <span className="og-page-count">{totalPages ? `Trang ${page} / ${totalPages}` : `Trang ${page}`}</span>
      {rows.length > pageSize && <Link className="chip" href={pageUrl(page + 1)}>Trang sau →</Link>}
    </nav>}
  </>;
}
