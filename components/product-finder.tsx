"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Minus, Plus, Search, SlidersHorizontal, Leaf, Wheat, Waves } from "lucide-react";
import { animals, catalogUrl, featuredFeed, type Animal, type ProductCardData } from "@/lib/catalog";
import { FarmBanner } from "./farm-banner";
import { farmHabitats } from "./farm-animals";
import { FeaturedProductCard } from "./home-product-carousel";

const sceneActions = {
  heo: { label: "Gọi đàn lợn", icon: Leaf },
  ga: { label: "Rải thóc", icon: Wheat },
  "ngan-vit": { label: "Tạo gợn nước", icon: Waves },
};

export type Facet = { animal: Animal | null; stage: string | null; group: string | null };

function CatalogFilterSelection({ value, children }: { value?: string; children: ReactNode }) {
  return (
    <span className="catalog-filter-select">
      {children}
      <span className="catalog-filter-selection" aria-hidden="true">
        {value || "Tất cả"}
      </span>
    </span>
  );
}

function AnimalProducts({ animal, products }: { animal: Animal; products: ProductCardData[] }) {
  const [stage, setStage] = useState("");
  const stages = [...new Set(products.flatMap(item => item.stage ? [item.stage] : []))].sort();
  const selected = stages.includes(stage) ? stage : "";
  const matches = products.filter(item => !selected || item.stage === selected);
  const cards = featuredFeed(matches);
  return <>
    <div className="pasture-tools">
      <h3>{selected || "Sản phẩm nổi bật"}</h3>
      {stages.length > 0 && <label className="field">
        <span className="og-home-visually-hidden">Giai đoạn nuôi</span>
        <select name="giaidoan" value={selected} onChange={event => setStage(event.target.value)}>
          <option value="">Tất cả giai đoạn</option>
          {stages.map(value => <option key={value}>{value}</option>)}
        </select>
      </label>}
    </div>
    <div className="pasture-products" aria-live="polite">
      {cards.map(product => <FeaturedProductCard key={product.id} product={product} />)}
    </div>
    <Link className="button pasture-more" href={catalogUrl({ danhmuc:"thuc-an", vatnuoi:animal, giaidoan:selected })}>
      Xem {matches.length} sản phẩm <ArrowRight size={17} aria-hidden="true" />
    </Link>
  </>;
}

export function ProductFinder({ items }: { items: ProductCardData[] }) {
  const [active, setActive] = useState<Animal | null>(null);
  const groups = (Object.keys(animals) as Animal[]).map(animal => ({
    animal, products: items.filter(item => item.animal === animal),
  })).filter(group => group.products.length);

  return <section id="chon-giai-phap" className="pastures og-home-section" aria-labelledby="home-finder-title">
    <div className="og-home-wrap">
      <div className="og-df-section-head">
        <h2 id="home-finder-title">Giải pháp theo vật nuôi</h2>
        <p>Chọn vật nuôi và giai đoạn chăm sóc để tìm thức ăn phù hợp cho đàn của bạn.</p>
      </div>
      <div className="pasture-list">
        {groups.map(({animal,products}) => {
          const habitat = animal === "heo" || animal === "ga" || animal === "ngan-vit" ? animal : null;
          const expanded = active === animal;
          const label = habitat ? farmHabitats[habitat].label : animals[animal];
          const sceneAction = habitat ? sceneActions[habitat] : null;
          return <div className="pasture" key={animal} data-animal={animal} data-open={expanded}>
            <div className="pasture-cover">
              <button type="button" className="pasture-banner" aria-expanded={expanded}
                aria-controls={`pasture-${animal}`} onClick={event => {
                  const button = event.currentTarget;
                  setActive(expanded ? null : animal);
                  if (!expanded) requestAnimationFrame(() => {
                    const rect = button.getBoundingClientRect();
                    if (rect.top < 0 || rect.bottom > innerHeight*.57 || (innerWidth < 781 && rect.top > 56)) {
                      button.scrollIntoView({ block:"start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
                    }
                  });
                }}>
                <img src={habitat ? farmHabitats[habitat].image : "/assets/home/toan-canh.webp"} alt="" loading="lazy" />
                {habitat && <FarmBanner animal={habitat} expanded={expanded} />}
                <span className="pasture-title">
                  <span>Thức ăn cho</span>
                  <strong>{label}</strong>
                  <span>{products.length} sản phẩm</span>
                </span>
                <span className="pasture-toggle" aria-hidden="true">{expanded ? <Minus /> : <Plus />}</span>
              </button>
              {sceneAction && <button type="button" className="pasture-interact">
                <sceneAction.icon size={14} aria-hidden="true" /> {sceneAction.label}
              </button>}
            </div>
            <div className="pasture-panel" id={`pasture-${animal}`} hidden={!expanded}>
              {expanded && <AnimalProducts animal={animal} products={products} />}
            </div>
          </div>;
        })}
      </div>
      <div className="og-df-section-cta">
        <Link className="og-home-text-link" href="/san-pham">Xem tất cả sản phẩm <ArrowRight size={17} aria-hidden="true" /></Link>
      </div>
    </div>
  </section>;
}

type CatalogSelection = { animal: string; stage: string; group: string };

export function CatalogFilters({
  items,
  category,
  selected,
  search,
}: {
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
  const stages = [...new Set(animalItems.flatMap((item) => (item.stage ? [item.stage] : [])))].sort();
  const availableAnimals = new Set(items.map((item) => item.animal));
  const groups = [
    ...new Set(animalItems.flatMap((item) => (item.group && (!stage || item.stage === stage) ? [item.group] : []))),
  ].sort();
  const filterCount = [animal, stage, group].filter(Boolean).length;

  function applyFilters(next: CatalogSelection) {
    const query = searchInput.current?.value.trim() ?? search;
    const url = catalogUrl({ danhmuc: category, vatnuoi: next.animal, giaidoan: next.stage, nhom: next.group, q: query });
    startTransition(() => {
      setSelection(next);
      router.push(url, { scroll: false });
    });
  }

  return (
    <form
      action="/san-pham"
      className="catalog-filter catalog-filter-full"
      data-expanded={filtersOpen}
      aria-busy={isPending}
      onSubmit={(event) => {
        event.preventDefault();
        applyFilters(selection);
      }}
    >
      <input type="hidden" name="danhmuc" value={category} />
      <div className="catalog-search">
        <label className="field">
          Tên hoặc mã
          <input
            ref={searchInput}
            name="q"
            type="search"
            defaultValue={search}
            placeholder="Nhập tên hoặc mã"
            maxLength={160}
          />
        </label>
        <button className="catalog-search-submit" type="submit" aria-label="Tìm sản phẩm">
          <Search size={19} aria-hidden="true" />
        </button>
      </div>
      <button
        className="catalog-filter-toggle"
        type="button"
        aria-controls="catalog-filter-options"
        aria-expanded={filtersOpen}
        onClick={() => setFiltersOpen(!filtersOpen)}
      >
        <SlidersHorizontal size={17} aria-hidden="true" /> Bộ lọc{filterCount > 0 ? ` (${filterCount})` : ""}
      </button>
      <div id="catalog-filter-options" className="catalog-filter-options">
        <label className="field">
          Vật nuôi
          <CatalogFilterSelection value={animals[animal as Animal]}>
            <select
              name="vatnuoi"
              value={animal}
              onChange={(event) => {
                const value = event.target.value;
                const keepGroup = items.some((item) => (!value || item.animal === value) && item.group === group);
                applyFilters({ animal: value, stage: "", group: keepGroup ? group : "" });
              }}
            >
              <option value="">Tất cả</option>
              {Object.entries(animals)
                .filter(([value]) => value === animal || availableAnimals.has(value as Animal))
                .map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
            </select>
          </CatalogFilterSelection>
        </label>
        <label className="field">
          Giai đoạn nuôi
          <CatalogFilterSelection value={stages.includes(stage) ? stage : undefined}>
            <select
              name="giaidoan"
              value={stage}
              onChange={(event) => {
                const value = event.target.value;
                const keepGroup = animalItems.some((item) => (!value || item.stage === value) && item.group === group);
                applyFilters({ animal, stage: value, group: keepGroup ? group : "" });
              }}
            >
              <option value="">Tất cả</option>
              {stages.map((label) => (
                <option value={label} key={label}>
                  {label}
                </option>
              ))}
            </select>
          </CatalogFilterSelection>
        </label>
        <label className="field">
          Nhóm sản phẩm
          <CatalogFilterSelection value={groups.includes(group) ? group : undefined}>
            <select
              name="nhom"
              value={group}
              onChange={(event) => applyFilters({ animal, stage, group: event.target.value })}
            >
              <option value="">Tất cả</option>
              {groups.map((label) => (
                <option value={label} key={label}>
                  {label}
                </option>
              ))}
            </select>
          </CatalogFilterSelection>
        </label>
      </div>
      <button className="button catalog-filter-submit" type="submit">
        <Search size={17} aria-hidden="true" /> Lọc sản phẩm
      </button>
    </form>
  );
}
