"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import { animals, type Animal, type Product } from "@/lib/catalog";
import { ProductPicture } from "@/components/product-packaging";

type Preview = Pick<Product, "code" | "name" | "slug" | "image_url" | "images">;
export type Facet = { animal: Animal | null; stage: string | null; group: string | null; preview?: Preview };

const homeAnimalCards = [
  { key: "heo", label: "Heo", image: "/assets/trang-trai.webp" },
  { key: "ga", label: "Gà", image: "/assets/khu-um.webp" },
  { key: "ngan-vit", label: "Ngan/vịt", image: "/assets/home/ngan-vit.webp" },
] as const;

export function ProductFinder({ items, category = "thuc-an", selected = {}, full = false }: {
  items: Facet[];
  category?: string;
  selected?: { animal?: string; stage?: string; group?: string; search?: string };
  full?: boolean;
}) {
  const cards = full ? [] : homeAnimalCards.filter(({ key }) => items.some((item) => item.animal === key));
  const [animal, setAnimal] = useState(selected.animal ?? cards[0]?.key ?? "");
  const [stage, setStage] = useState(selected.stage ?? "");
  const [group, setGroup] = useState(selected.group ?? "");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const animalItems = items.filter((item) => !animal || item.animal === animal);
  const stages = [...new Set(animalItems.flatMap((item) => item.stage ? [item.stage] : []))].sort();
  const matches = full ? [] : animalItems.filter((item) => !stage || item.stage === stage);
  const spotlight = matches.find((item) => item.preview?.image_url) ?? matches.find((item) => item.preview);
  function chooseAnimal(value: string) {
    setAnimal(value);
    setStage("");
    if (group && !items.some((item) => (!value || item.animal === value) && item.group === group)) setGroup("");
  }
  if (!full) return <section id="chon-giai-phap" className="og-home-wrap og-home-section og-home-finder" aria-labelledby="home-finder-title">
    <div className="og-home-section-head">
      <div>
        <h2 id="home-finder-title" data-home-reveal="heading">Bạn đang nuôi gì?</h2>
        <p>Tra cứu thức ăn chăn nuôi theo vật nuôi và giai đoạn nuôi.</p>
      </div>
      <Link className="og-home-text-link" href="/san-pham">Xem toàn bộ</Link>
    </div>
    {cards.length ? <div className="og-home-finder-studio">
      <form className="og-home-finder-options" action="/san-pham">
        <input type="hidden" name="danhmuc" value={category} />
        <fieldset className="og-home-animals">
          <legend className="og-home-visually-hidden">Vật nuôi</legend>
          {cards.map((card) => <label className="og-home-animal" key={card.key} data-home-reveal="card">
            <input type="radio" name="vatnuoi" value={card.key} checked={animal === card.key}
              onChange={() => chooseAnimal(card.key)} />
            <span className="og-home-animal-photo" data-animal={card.key}>
              <img src={card.image} alt="" width={390} height={230} loading="lazy" />
              <span><strong>{card.label}</strong><span className="og-home-animal-check" aria-hidden="true">✓</span></span>
            </span>
          </label>)}
        </fieldset>
        <p className="og-home-photo-note">Ảnh vật nuôi minh họa</p>
        <div className="og-home-find-controls">
          <label className="field">Giai đoạn nuôi
            <select name="giaidoan" value={stage} onChange={(event) => setStage(event.target.value)}>
              <option value="">Tất cả giai đoạn</option>
              {stages.map((label) => <option value={label} key={label}>{label}</option>)}
            </select>
          </label>
          <button className="button" type="submit">Xem sản phẩm</button>
        </div>
        <p className="og-home-finder-count" role="status">{matches.length} sản phẩm khớp bộ lọc</p>
      </form>
      {spotlight?.preview && <section className="og-home-finder-preview" aria-label="Xem nhanh sản phẩm" data-home-reveal="card">
        <div className="og-home-finder-product" key={spotlight.preview.slug}>
          <div className="og-home-finder-product-copy">
            <p className="og-home-finder-code">{spotlight.preview.code}</p>
            <h3>{spotlight.preview.name}</h3>
            <Link className="og-home-text-link" href={"/san-pham/" + spotlight.preview.slug}>Xem chi tiết</Link>
          </div>
          {spotlight.preview.image_url && <div className="og-home-finder-pack">
            <ProductPicture item={spotlight.preview} lazy />
          </div>}
        </div>
      </section>}
    </div> : <Link className="button og-home-glass" href="/san-pham">Xem danh mục sản phẩm</Link>}
  </section>;

  const availableAnimals = new Set(items.map((item) => item.animal));
  const groups = [...new Set(animalItems.flatMap((item) => item.group && (!stage || item.stage === stage) ? [item.group] : []))].sort();
  const filterCount = [animal, stage, group].filter(Boolean).length;
  return <form action="/san-pham" className="catalog-filter catalog-filter-full" data-expanded={filtersOpen}>
    <input type="hidden" name="danhmuc" value={category} />
    <div className="catalog-search">
      <label className="field">Tên hoặc mã sản phẩm
        <input name="q" type="search" defaultValue={selected.search} placeholder="Tên hoặc mã" maxLength={160} />
      </label>
      <button className="catalog-search-submit" type="submit" aria-label="Tìm sản phẩm"><Search size={19} aria-hidden="true" /></button>
    </div>
    <button className="catalog-filter-toggle" type="button" aria-controls="catalog-filter-options" aria-expanded={filtersOpen}
      onClick={() => setFiltersOpen(!filtersOpen)}>
      <SlidersHorizontal size={17} aria-hidden="true" /> Bộ lọc{filterCount > 0 ? ` (${filterCount})` : ""}
    </button>
    <div id="catalog-filter-options" className="catalog-filter-options">
    <label className="field">Vật nuôi
      <select name="vatnuoi" value={animal} onChange={(event) => chooseAnimal(event.target.value)}>
        <option value="">Tất cả vật nuôi</option>
        {Object.entries(animals).filter(([value]) => value === animal || availableAnimals.has(value as Animal))
          .map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select>
    </label>
    <label className="field">Giai đoạn nuôi
      <select name="giaidoan" value={stage} onChange={(event) => {
        const value = event.target.value;
        setStage(value);
        if (group && !animalItems.some((item) => (!value || item.stage === value) && item.group === group)) setGroup("");
      }}>
        <option value="">Tất cả giai đoạn</option>
        {stages.map((label) => <option value={label} key={label}>{label}</option>)}
      </select>
    </label>
    <label className="field">Nhóm sản phẩm<select name="nhom" value={group} onChange={(event) => setGroup(event.target.value)}>
      <option value="">Tất cả nhóm</option>
      {groups.map((label) => <option value={label} key={label}>{label}</option>)}
    </select></label>
    </div>
    <button className="button catalog-filter-submit" type="submit"><Search size={17} aria-hidden="true" /> Lọc sản phẩm</button>
  </form>;
}
