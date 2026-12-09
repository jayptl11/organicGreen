"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, SlidersHorizontal } from "lucide-react";
import { animals, catalogUrl, type Animal } from "@/lib/catalog";
import { HomeProductCarousel, type HomeProductPreview } from "./home-product-carousel";

export type Facet = { animal: Animal | null; stage: string | null; group: string | null; preview?: HomeProductPreview };

const homeAnimalCards = [
  { key: "heo", label: "Heo", image: "/assets/trang-trai.webp" },
  { key: "ga", label: "Gà", image: "/assets/khu-um.webp" },
  { key: "ngan-vit", label: "Ngan/vịt", image: "/assets/home/ngan-vit.webp" },
] as const;

function CatalogFilterSelection({ value, children }: { value?: string; children: ReactNode }) {
  return <span className="catalog-filter-select">
    {children}
    <span className="catalog-filter-selection" aria-hidden="true">{value || "Tất cả"}</span>
  </span>;
}

export function ProductFinder({ items }: { items: Facet[] }) {
  const cards = homeAnimalCards.filter(({ key }) => items.some((item) => item.animal === key));
  const [animal, setAnimal] = useState<string>(cards[0]?.key ?? "");
  const [stage, setStage] = useState("");
  const animalItems = items.filter((item) => !animal || item.animal === animal);
  const stages = [...new Set(animalItems.flatMap((item) => item.stage ? [item.stage] : []))].sort();
  const matches = animalItems.filter((item) => !stage || item.stage === stage);
  const previews = matches.flatMap(({ preview }) => preview ? [preview] : []);
  function chooseAnimal(value: string) {
    setAnimal(value);
    setStage("");
  }
  return <section id="chon-giai-phap" className="og-home-wrap og-home-section og-home-finder" aria-labelledby="home-finder-title">
    <div className="og-home-section-head">
      <div>
        <h2 id="home-finder-title" data-home-reveal="heading">Bạn đang nuôi gì?</h2>
        <p>Tra cứu thức ăn chăn nuôi theo vật nuôi và giai đoạn nuôi.</p>
      </div>
      <Link className="og-home-text-link" href="/san-pham">Xem danh mục thức ăn</Link>
    </div>
    {cards.length ? <div className="og-home-finder-studio">
      <form className="og-home-finder-options" action="/san-pham">
        <input type="hidden" name="danhmuc" value="thuc-an" />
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
      <HomeProductCarousel key={`${animal}:${stage}`} products={previews} finder />
    </div> : <Link className="button og-home-glass" href="/san-pham">Xem danh mục sản phẩm</Link>}
  </section>;
}

type CatalogSelection = { animal: string; stage: string; group: string };

export function CatalogFilters({ items, category, selected, search }: {
  items: Facet[];
  category: string;
  selected: CatalogSelection;
  search: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selection, setSelection] = useOptimistic(selected);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchInput.current) searchInput.current.value = search;
  }, [search]);

  const { animal, stage, group } = selection;
  const animalItems = items.filter((item) => !animal || item.animal === animal);
  const stages = [...new Set(animalItems.flatMap((item) => item.stage ? [item.stage] : []))].sort();
  const availableAnimals = new Set(items.map((item) => item.animal));
  const groups = [...new Set(animalItems.flatMap((item) => item.group && (!stage || item.stage === stage) ? [item.group] : []))].sort();
  const filterCount = [animal, stage, group].filter(Boolean).length;

  function applyFilters(next: CatalogSelection) {
    const query = searchInput.current?.value.trim() ?? search;
    const url = catalogUrl({ danhmuc: category, vatnuoi: next.animal, giaidoan: next.stage, nhom: next.group, q: query });
    startTransition(() => {
      setSelection(next);
      router.push(url, { scroll: false });
    });
  }

  return <form action="/san-pham" className="catalog-filter catalog-filter-full" data-expanded={filtersOpen} aria-busy={isPending}
    onSubmit={(event) => {
      event.preventDefault();
      applyFilters(selection);
    }}>
    <input type="hidden" name="danhmuc" value={category} />
    <div className="catalog-search">
      <label className="field">Tên hoặc mã
        <input ref={searchInput} name="q" type="search" defaultValue={search} placeholder="Nhập tên hoặc mã" maxLength={160} />
      </label>
      <button className="catalog-search-submit" type="submit" aria-label="Tìm sản phẩm"><Search size={19} aria-hidden="true" /></button>
    </div>
    <button className="catalog-filter-toggle" type="button" aria-controls="catalog-filter-options" aria-expanded={filtersOpen}
      onClick={() => setFiltersOpen(!filtersOpen)}>
      <SlidersHorizontal size={17} aria-hidden="true" /> Bộ lọc{filterCount > 0 ? ` (${filterCount})` : ""}
    </button>
    <div id="catalog-filter-options" className="catalog-filter-options">
    <label className="field">Vật nuôi
      <CatalogFilterSelection value={animals[animal as Animal]}>
        <select name="vatnuoi" value={animal} onChange={(event) => {
          const value = event.target.value;
          const keepGroup = items.some((item) => (!value || item.animal === value) && item.group === group);
          applyFilters({ animal: value, stage: "", group: keepGroup ? group : "" });
        }}>
          <option value="">Tất cả</option>
          {Object.entries(animals).filter(([value]) => value === animal || availableAnimals.has(value as Animal))
            .map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </CatalogFilterSelection>
    </label>
    <label className="field">Giai đoạn nuôi
      <CatalogFilterSelection value={stages.includes(stage) ? stage : undefined}>
        <select name="giaidoan" value={stage} onChange={(event) => {
          const value = event.target.value;
          const keepGroup = animalItems.some((item) => (!value || item.stage === value) && item.group === group);
          applyFilters({ animal, stage: value, group: keepGroup ? group : "" });
        }}>
          <option value="">Tất cả</option>
          {stages.map((label) => <option value={label} key={label}>{label}</option>)}
        </select>
      </CatalogFilterSelection>
    </label>
    <label className="field">Nhóm sản phẩm
      <CatalogFilterSelection value={groups.includes(group) ? group : undefined}>
        <select name="nhom" value={group} onChange={(event) => applyFilters({ animal, stage, group: event.target.value })}>
          <option value="">Tất cả</option>
          {groups.map((label) => <option value={label} key={label}>{label}</option>)}
        </select>
      </CatalogFilterSelection>
    </label>
    </div>
    <button className="button catalog-filter-submit" type="submit"><Search size={17} aria-hidden="true" /> Lọc sản phẩm</button>
  </form>;
}
