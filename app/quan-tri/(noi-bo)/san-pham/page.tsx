import type { Metadata } from "next";
import Link from "next/link";
import { AdminProductActions } from "@/components/admin-product-actions";
import { categories, param, productStatuses, type Query } from "@/lib/catalog";
import { productsForAdmin } from "@/lib/data";

export const metadata: Metadata = { title: "Quản lý sản phẩm" };

export default async function AdminProducts({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const category = param(query, "danhmuc");
  const status = param(query, "trangthai");
  const search = param(query, "q");
  const outcome = param(query, "thao-tac");
  const pageSize = 25;
  const page = Math.max(1, Math.min(10000, Number.parseInt(param(query, "trang"), 10) || 1));
  const rows = await productsForAdmin({ category, status, search, offset: (page - 1) * pageSize, limit: pageSize + 1 });
  const products = rows.slice(0, pageSize);
  const filters = { danhmuc: category, trangthai: status, q: search, trang: page > 1 ? String(page) : "" };
  function pageUrl(number: number) {
    const params = new URLSearchParams(Object.entries({ ...filters, trang: number > 1 ? String(number) : "" }).filter(([, value]) => value));
    return "/quan-tri/san-pham" + (params.size ? "?" + params : "");
  }
  return <>
    <div className="section-heading">
      <h1>Quản lý sản phẩm</h1>
      <div className="product-actions">
        <Link className="button outline" href="/quan-tri/san-pham/nhap-excel">Nhập Excel</Link>
        <Link className="button" href="/quan-tri/san-pham/them">Thêm sản phẩm</Link>
      </div>
    </div>
    {param(query, "da-luu") && <p className="form-message success-message" role="status">Đã lưu sản phẩm.</p>}
    {outcome === "da-xoa" && <p className="form-message success-message" role="status">Đã xóa sản phẩm.</p>}
    <form className="catalog-filter admin-filter" action="/quan-tri/san-pham">
      <label className="field">Danh mục<select name="danhmuc" defaultValue={category}>
        <option value="">Tất cả</option>{Object.entries(categories).map(([key, value]) => <option key={key} value={key}>{value.name}</option>)}
      </select></label>
      <label className="field">Trạng thái<select name="trangthai" defaultValue={status}>
        <option value="">Tất cả</option>{Object.entries(productStatuses).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
      </select></label>
      <label className="field search-field">Tên hoặc mã<input type="search" name="q" defaultValue={search} maxLength={160} /></label>
      <button className="button" type="submit">Lọc</button>
    </form>
    {products.length ? <div className="table-wrap"><table className="admin-products-table">
      <thead><tr><th scope="col">Mã</th><th scope="col">Tên sản phẩm</th><th scope="col">Danh mục</th>
        <th scope="col">Trạng thái</th><th scope="col" className="admin-product-actions-cell">Thao tác</th></tr></thead>
      <tbody>{products.map((product) => <tr key={product.id}>
        <td>{product.code}</td>
        <td><Link className="inline-link" href={"/quan-tri/san-pham/" + product.id}>{product.name}</Link></td>
        <td>{categories[product.category].name}</td><td><span className="tag">{productStatuses[product.status]}</span></td>
        <td className="admin-product-actions-cell"><AdminProductActions product={{ id: product.id, code: product.code, updated_at: product.updated_at }}
          filters={filters} /></td>
      </tr>)}</tbody>
    </table></div> : <div className="empty"><p>Chưa có sản phẩm phù hợp.</p></div>}
    {(page > 1 || rows.length > pageSize) && <nav className="filters pager" aria-label="Trang sản phẩm quản trị">
      {page > 1 && <Link className="chip" href={pageUrl(page - 1)}>← Trang trước</Link>}
      {rows.length > pageSize && <Link className="chip" href={pageUrl(page + 1)}>Trang sau →</Link>}
    </nav>}
  </>;
}
