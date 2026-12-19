import type { Metadata } from "next";
import Link from "next/link";
import { PublicMasthead, ProductCard } from "@/components/public";
import { ConsultationLink } from "@/components/consultation-dialog";
import { CatalogFilters } from "@/components/product-finder";
import { animals, catalogUrl, categories, dupeKey, param, type Category, type Query } from "@/lib/catalog";
import { readPublicProductCards } from "@/lib/public-product-cache";

export const metadata: Metadata = {
  title: "Sản phẩm chăn nuôi", description: "Tra cứu sản phẩm Organic Green theo tên, mã, vật nuôi và giai đoạn nuôi.",
  alternates: { canonical: "/san-pham" },
};

export default async function Catalog({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const legacyCategory = param(query, "nhom");
  const selectedCategory = param(query, "danhmuc") || (Object.hasOwn(categories, legacyCategory) ? legacyCategory : "");
  const category: Category = Object.hasOwn(categories, selectedCategory) ? selectedCategory as Category : "thuc-an";
  const available = await readPublicProductCards(category);
  const animal = param(query, "vatnuoi");
  const stage = param(query, "giaidoan");
  const group = selectedCategory === legacyCategory ? "" : legacyCategory;
  const search = param(query, "q");
  const searchKey = dupeKey(search);
  const matches = available.filter((item) =>
    (!animal || item.animal === animal) && (!stage || item.stage === stage) && (!group || item.group_name === group) &&
    (!searchKey || dupeKey(item.name + " " + item.code).includes(searchKey)));
  const size = 12;
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const page = Math.min(pages, Math.max(1, Number.parseInt(param(query, "trang"), 10) || 1));
  const shown = matches.slice((page - 1) * size, page * size);
  const current = { danhmuc: category, vatnuoi: animal, giaidoan: stage, nhom: group, q: search };
  const hasFilters = Boolean(animal || stage || group || search);
  const categoryLink = catalogUrl({ danhmuc: category });
  return <div className="og-public og-catalog">
    <PublicMasthead title={category === "thuc-an" ? <>Thức ăn <em>chăn nuôi</em></> : categories[category].name} crumbs={[[null, "Sản phẩm"]]}
      description={categories[category].copy}
      photo={{ name: "trang-trai", alt: "Người chăn nuôi tại máng ăn của đàn heo" }} />
    <div className="og-public-wrap og-catalog-body og-public-section">
      <nav className="filters qa-category-tabs" aria-label="Danh mục sản phẩm">
        {Object.entries(categories).map(([key, entry]) => <Link key={key} className={`chip${key === category ? " active" : ""}`}
          href={catalogUrl({ danhmuc: key })} aria-current={key === category ? "page" : undefined}>{entry.name}</Link>)}
      </nav>
      {available.length > 0 && <CatalogFilters category={category} selected={{ animal, stage, group }} search={search}
        items={available.map((item) => ({ animal: item.animal, stage: item.stage, group: item.group_name }))} />}
      {shown.length > 0 && <div className="result-bar">
        <p className="dim" role="status">{matches.length} sản phẩm{animal && Object.hasOwn(animals, animal) ? " · " + animals[animal as keyof typeof animals] : ""}{stage ? " · " + stage : ""}</p>
        {hasFilters && <Link className="inline-link" href={categoryLink} scroll={false}>Bỏ bộ lọc</Link>}
      </div>}
      {shown.length ? <div className="product-grid">{shown.map((item, index) => <ProductCard item={item} key={item.id} eager={index === 0} />)}</div>
        : <section className="empty catalog-empty">
          {!available.length && category !== "thuc-an" && <span className="tag">Đang cập nhật</span>}
          <h2>{available.length ? "Không tìm thấy sản phẩm phù hợp" : category === "thuc-an"
            ? "Danh mục này chưa có sản phẩm" : `Tìm hiểu về ${categories[category].name.toLowerCase()}`}</h2>
          <p>{available.length ? "Thử từ khóa khác hoặc xem lại các sản phẩm trong danh mục." : categories[category].copy}</p>
          <div className="product-actions">
            {available.length > 0 && <Link className="button outline" href={categoryLink} scroll={false}>Bỏ bộ lọc</Link>}
            <ConsultationLink className="button">Nhận tư vấn</ConsultationLink>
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
