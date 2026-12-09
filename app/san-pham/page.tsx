import type { Metadata } from "next";
import Link from "next/link";
import { PublicMasthead, ProductCard } from "@/components/public";
import { CatalogFilters } from "@/components/product-finder";
import { animals, catalogUrl, categories, dupeKey, param, type Query } from "@/lib/catalog";
import { readPublicProductCards } from "@/lib/public-product-cache";

export const metadata: Metadata = {
  title: "Sản phẩm chăn nuôi", description: "Tra cứu sản phẩm Organic Green theo tên, mã, vật nuôi và giai đoạn nuôi.",
  alternates: { canonical: "/san-pham" },
};

export default async function Catalog({ searchParams }: { searchParams: Promise<Query> }) {
  const [query, products] = await Promise.all([searchParams, readPublicProductCards()]);
  const category = param(query, "danhmuc");
  const animal = param(query, "vatnuoi");
  const stage = param(query, "giaidoan");
  const group = param(query, "nhom");
  const search = param(query, "q");
  const available = products.filter((item) => !category || item.category === category);
  const matches = available.filter((item) =>
    (!animal || item.animal === animal) && (!stage || item.stage === stage) && (!group || item.group_name === group) &&
    (!search || dupeKey(item.name + " " + item.code).includes(dupeKey(search))));
  const size = 12;
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const page = Math.min(pages, Math.max(1, Number.parseInt(param(query, "trang"), 10) || 1));
  const shown = matches.slice((page - 1) * size, page * size);
  const current = { danhmuc: category, vatnuoi: animal, giaidoan: stage, nhom: group, q: search };
  const hasFilters = Boolean(animal || stage || group || search);
  const categoryLink = catalogUrl({ danhmuc: category });
  const options = [["", "Tất cả"], ...Object.entries(categories).map(([key, item]) => [key, item.name])];
  return <div className="og-public og-catalog">
    <PublicMasthead title={<>Sản phẩm <em>chăn nuôi</em></>} crumbs={[[null, "Sản phẩm"]]}
      description="Tra cứu theo tên, mã sản phẩm, vật nuôi hoặc giai đoạn nuôi."
      photo={{ name: "trang-trai", alt: "Người chăn nuôi tại máng ăn của đàn heo" }} />
    <div className="og-public-wrap og-catalog-body og-public-section">
      <nav className="filters og-public-segments" aria-label="Danh mục sản phẩm">
        {options.map(([key, label]) => <Link key={key} className={"chip" + (key === category ? " active" : "")}
          href={catalogUrl({ danhmuc: key })} scroll={false} aria-current={key === category ? "true" : undefined}>{label}</Link>)}
      </nav>
      {available.length > 0 && <CatalogFilters category={category} selected={{ animal, stage, group }} search={search}
        items={available.map((item) => ({ animal: item.animal, stage: item.stage, group: item.group_name }))} />}
      {shown.length > 0 && <div className="result-bar">
        <p className="dim" role="status">{matches.length} sản phẩm{animal && Object.hasOwn(animals, animal) ? " · " + animals[animal as keyof typeof animals] : ""}{stage ? " · " + stage : ""}</p>
        {hasFilters && <Link className="inline-link" href={categoryLink} scroll={false}>Bỏ bộ lọc</Link>}
      </div>}
      {shown.length ? <div className="product-grid">{shown.map((item, index) => <ProductCard item={item} key={item.id} eager={index === 0} />)}</div>
        : <section className="empty catalog-empty">
          <h2>{available.length ? "Không tìm thấy sản phẩm phù hợp" : "Danh mục này chưa có sản phẩm"}</h2>
          <p>{available.length ? "Thử từ khóa khác hoặc xem lại các sản phẩm trong danh mục." : "Bạn có thể xem các danh mục khác hoặc liên hệ Organic Green để được hỗ trợ."}</p>
          <div className="product-actions">
            {available.length ? <Link className="button outline" href={categoryLink} scroll={false}>Bỏ bộ lọc</Link> :
              <Link className="button outline" href="/san-pham" scroll={false}>Xem tất cả sản phẩm</Link>}
            <Link className="button" href="/lien-he#nhan-tu-van">Nhận tư vấn</Link>
          </div>
        </section>}
      {pages > 1 && <nav className="pager filters" aria-label="Trang kết quả">
        {page > 1 && <Link className="chip" href={catalogUrl({ ...current, trang: String(page - 1) })}>← Trang trước</Link>}
        <span className="og-page-count">Trang {page}/{pages}</span>
        {page < pages && <Link className="chip" href={catalogUrl({ ...current, trang: String(page + 1) })}>Trang sau →</Link>}
      </nav>}
    </div>
  </div>;
}
