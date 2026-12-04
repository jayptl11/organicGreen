import type { Metadata } from "next";
import Link from "next/link";
import { AdminProductActions } from "@/components/admin-product-actions";
import { categories, dupeKey, param, productStatuses, type Query } from "@/lib/catalog";
import { allProducts } from "@/lib/data";

export const metadata: Metadata = { title: "Quản lý sản phẩm" };

export default async function AdminProducts({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const category = param(query, "danhmuc");
  const status = param(query, "trangthai");
  const search = param(query, "q");
  const trash = param(query, "thung-rac") === "1";
  const outcome = param(query, "thao-tac");
  const products = (await allProducts()).filter((item) =>
    Boolean(item.deleted_at) === trash && (!category || item.category === category) && (!status || item.status === status) &&
    (!search || dupeKey(item.name + " " + item.code).includes(dupeKey(search))));
  return <>
    <div className="section-heading">
      <h1>Quản lý sản phẩm</h1>
      <div className="product-actions">
        <Link className="button outline" href="/quan-tri/san-pham/nhap-excel">Nhập Excel</Link>
        <Link className="button" href="/quan-tri/san-pham/them">Thêm sản phẩm</Link>
      </div>
    </div>
    {param(query, "da-luu") && <p className="form-message success-message" role="status">Đã lưu sản phẩm.</p>}
    {outcome === "da-xoa" && <p className="form-message success-message" role="status">Đã đưa sản phẩm vào Thùng rác.</p>}
    {outcome === "da-khoi-phuc" && <p className="form-message success-message" role="status">Đã khôi phục sản phẩm.</p>}
    <nav className="filters admin-product-views" aria-label="Danh sách sản phẩm">
      <Link className={`chip${trash ? "" : " active"}`} href="/quan-tri/san-pham" aria-current={trash ? undefined : "page"}>Danh sách</Link>
      <Link className={`chip${trash ? " active" : ""}`} href="/quan-tri/san-pham?thung-rac=1" aria-current={trash ? "page" : undefined}>Thùng rác</Link>
    </nav>
    <form className="catalog-filter admin-filter" action="/quan-tri/san-pham">
      {trash && <input type="hidden" name="thung-rac" value="1" />}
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
        <th scope="col">{trash ? "Trạng thái trước khi xóa" : "Trạng thái"}</th><th scope="col" className="admin-product-actions-cell">Thao tác</th></tr></thead>
      <tbody>{products.map((product) => <tr key={product.id}>
        <td>{product.code}</td>
        <td>{trash ? product.name : <Link className="inline-link" href={"/quan-tri/san-pham/" + product.id}>{product.name}</Link>}</td>
        <td>{categories[product.category].name}</td><td><span className="tag">{productStatuses[product.status]}</span></td>
        <td className="admin-product-actions-cell"><AdminProductActions product={{ id: product.id, code: product.code, updated_at: product.updated_at }} trash={trash}
          filters={{ danhmuc: category, trangthai: status, q: search }} /></td>
      </tr>)}</tbody>
    </table></div> : <div className="empty"><p>{trash && !category && !status && !search ? "Thùng rác đang trống." : "Chưa có sản phẩm phù hợp."}</p></div>}
  </>;
}
