import type { Metadata } from "next";
import Link from "next/link";
import { PublicMasthead, ProductCard } from "@/components/public";
import { ProductFinder } from "@/components/product-finder";
import { animals, catalogUrl, categories, dupeKey, param, type Query } from "@/lib/catalog";
import { listProducts } from "@/lib/data";

export const metadata: Metadata = {
  title: "Sản phẩm chăn nuôi", description: "Tra cứu sản phẩm Organic Green theo tên, mã, vật nuôi và giai đoạn nuôi.",
  alternates: { canonical: "/san-pham" },
};

export default async function Catalog({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const category = param(query, "danhmuc");
  const animal = param(query, "vatnuoi");
  const stage = param(query, "giaidoan");
  const group = param(query, "nhom");
  const search = param(query, "q");
  const products = await listProducts();
  const available = products.filter((item) => !category || item.category === category);
  const matches = available.filter((item) =>
    (!animal || item.animal === animal) && (!stage || item.stage === stage) && (!group || item.group_name === group) &&
    (!search || dupeKey(item.name + " " + item.code).includes(dupeKey(search))));
  const size = 12;
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const page = Math.min(pages, Math.max(1, Number.parseInt(param(query, "trang"), 10) || 1));
  const shown = matches.slice((page - 1) * size, page * size);
  const current = { danhmuc: category, vatnuoi: animal, giaidoan: stage, nhom: group, q: search };
  const options = [["", "Tất cả"], ...Object.entries(categories).map(([key, item]) => [key, item.name])];
  return <div className="og-public og-catalog">
    <PublicMasthead title={<>Sản phẩm <em>chăn nuôi</em></>} crumbs={[[null, "Sản phẩm"]]}
      description="Tra cứu theo tên, mã sản phẩm, vật nuôi hoặc giai đoạn nuôi."
      photo={{ name: "trang-trai", alt: "Người chăn nuôi tại máng ăn của đàn heo" }} />
    <div className="og-public-wrap og-catalog-body og-public-section">
      <nav className="filters og-public-segments" aria-label="Danh mục sản phẩm">
        {options.map(([key, label]) => <Link key={key} className={"chip" + (key === category ? " active" : "")}
          href={catalogUrl({ danhmuc: key })} aria-current={key === category ? "true" : undefined}>{label}</Link>)}
      </nav>
      <ProductFinder full key={catalogUrl(current)} category={category}
        selected={{ animal, stage, group, search }} items={available.map((item) => ({ animal: item.animal, stage: item.stage, group: item.group_name }))} />
      <div className="result-bar">
        <p className="dim">{matches.length} sản phẩm{animal && Object.hasOwn(animals, animal) ? " · " + animals[animal as keyof typeof animals] : ""}{stage ? " · " + stage : ""}</p>
        {Object.values(current).some(Boolean) && <Link className="inline-link" href="/san-pham">Xóa bộ lọc</Link>}
      </div>
      {shown.length ? <div className="product-grid">{shown.map((item) => <ProductCard item={item} key={item.id} />)}</div>
        : <section className="empty"><h3>Chưa có sản phẩm phù hợp</h3>
          <p>Thử đổi bộ lọc hoặc gửi nhu cầu để đội tư vấn hỗ trợ.</p>
          <Link className="button" href="/lien-he#nhan-tu-van">Nhận tư vấn</Link></section>}
      {pages > 1 && <nav className="pager filters" aria-label="Trang kết quả">
        {page > 1 && <Link className="chip" href={catalogUrl({ ...current, trang: String(page - 1) })}>← Trước</Link>}
        <span className="og-page-count">Trang {page}/{pages}</span>
        {page < pages && <Link className="chip" href={catalogUrl({ ...current, trang: String(page + 1) })}>Sau →</Link>}
      </nav>}
    </div>
  </div>;
}
