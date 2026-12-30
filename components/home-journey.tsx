"use client";

import Link from "next/link";
import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type TouchEvent } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Pause, Play, Plus, Minus } from "lucide-react";
import { animals, catalogUrl, featuredFeed, type Animal, type ProductCardData } from "@/lib/catalog";
import { productImages } from "@/lib/packaging";
import { journeyGalleries, orderedPhotos, type SectionContent, type SectionValues } from "@/lib/site-content";
import { EditableSection } from "./site-editor";
import { ProductImageDisplay } from "./product-packaging";
import { AnimalProducts } from "./product-finder";

type Gallery = typeof journeyGalleries[number];
type GalleryPhoto = Gallery["photos"][number];
type JourneyValues = SectionValues<"home-journey">;

function useGallery(expanded: boolean) {
  const section = useRef<HTMLElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const [playing, setPlaying] = useState(true);
  const running = playing && visible && !expanded;

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setPlaying(!motion.matches);
    let inView = false;
    const syncVisibility = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= .15;
      syncVisibility();
    }, { threshold: 0.15 });
    observer.observe(section.current!);
    syncMotion();
    motion.addEventListener("change", syncMotion);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", syncMotion);
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setIndex(i => (i + 1) % 3), 5200);
    return () => clearTimeout(timer);
  }, [index, running]);

  function move(offset: number) {
    setIndex(i => (i + offset + 3) % 3);
  }

  function onTouchStart(event: TouchEvent) {
    const touch = event.touches[0];
    if (event.target instanceof Element && event.target.closest(".pasture-panel")) {
      start.current = null;
      return;
    }
    start.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
  }

  function onTouchEnd(event: TouchEvent) {
    const origin = start.current;
    start.current = null;
    if (!origin || event.touches.length) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - origin.x;
    if (Math.abs(dx) > 42 && Math.abs(dx) > 1.5 * Math.abs(touch.clientY - origin.y)) {
      move(dx < 0 ? 1 : -1);
    }
  }

  return {
    index, setIndex, move, running, playing, setPlaying, visible,
    sectionProps: {
      ref: section, onTouchStart, onTouchEnd,
      onTouchCancel: () => { start.current = null; },
      onFocusCapture: (event: React.FocusEvent) => {
        if (event.target.matches(":focus-visible")) setPlaying(false);
      },
    },
  };
}

function Chapter({ gallery, values, products }: {
  gallery: Gallery; values: JourneyValues; products: ProductCardData[];
}) {
  const [expanded, setExpanded] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const { index, setIndex, move, running, playing, setPlaying, visible, sectionProps } = useGallery(expanded);
  const reduced = useReducedMotion();
  const photos = orderedPhotos<GalleryPhoto>(gallery.photos, values[gallery.order]);
  const title = values[gallery.title];
  const factory = gallery.id === "nha-may";
  const farm = gallery.id === "trang-trai";
  const heading = "journey-" + gallery.id;
  const feed = gallery.id === "thuc-an";
  const current = photos[index];
  const selected = expanded && "animal" in current ? current.animal : null;

  function chooseAnimal(animal: Animal, position: number) {
    setIndex(position);
    if (selected === animal) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
    requestAnimationFrame(() => {
      panel.current?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    });
  }
  return <section {...sectionProps} className={`journey journey-${gallery.id}`} id={gallery.id}
    aria-labelledby={heading} data-running={running} data-current={index}>
    {feed && <div id="chon-giai-phap" />}
    {factory && <div className="journey-panorama">
      {photos.map((photo, i) => <img key={photo.src} src={values[photo.src]} alt={values[photo.alt]}
        aria-hidden={index !== i} data-active={index === i} loading="lazy" decoding="async" />)}
    </div>}
    <div className="og-home-wrap journey-inner">
      <div className="journey-copy">
        <h2 id={heading}>{title}</h2>
        <p>{values[gallery.copy]}</p>
        {factory && <div className="journey-links">
          <Link href="/lien-he">Địa chỉ nhà máy <ArrowUpRight size={18} /></Link>
        </div>}
        {farm && <div className="journey-links"><Link href="/cong-dong">
          Xem chia sẻ từ trang trại <ArrowUpRight size={18} />
        </Link></div>}
      </div>

      {farm && <div className="journey-album">
        {photos.map((photo, i) => <motion.button key={photo.src} type="button"
          layout={!reduced && visible} layoutDependency={index} transition={{ layout: { duration: .85, ease: [.22, .72, .24, 1] } }}
          data-position={(i - index + 3) % 3} aria-pressed={i === index}
          aria-label={values[photo.alt]} onClick={() => i === index ? move(1) : setIndex(i)}>
          <motion.span layout={!reduced && visible} layoutDependency={index} transition={{ layout: { duration: .85, ease: [.22, .72, .24, 1] } }}>
            <img src={values[photo.src]} alt="" loading="lazy" decoding="async" />
          </motion.span>
        </motion.button>)}
      </div>}

      {gallery.id === "thuc-an" && <div className="journey-deck">
        {orderedPhotos(gallery.photos, values.order3).map((photo, i) => {
          const matching = products.filter(p => p.animal === photo.animal);
          const available = matching.filter(p => productImages(p).length);
          const [ranked] = featuredFeed(available);
          const item = ranked?.featured_rank ? ranked : available.find(p => p.code === photo.code) ?? ranked;
          const [face] = productImages(item);
          const isSelected = selected === photo.animal;
          return <div key={photo.src} className="journey-feed" data-animal={photo.animal}
            data-position={(i - index + 3) % 3}>
            <button type="button" className="pasture-banner" aria-expanded={isSelected} aria-controls="feed-selection"
              aria-label={`Thức ăn cho ${photo.label} · ${matching.length} sản phẩm`}
              onClick={() => chooseAnimal(photo.animal, i)}
              onFocus={event => { if (!expanded && event.target.matches(":focus-visible")) setIndex(i); }}>
              <span className="journey-scene">
                <Image src={values[photo.src]} alt={values[photo.alt]} fill
                  sizes="(max-width: 760px) 75vw, (max-width: 1200px) 40vw, 430px"
                  unoptimized={!values[photo.src].startsWith("/assets/")} />
                <span className="journey-label">{photo.label} {isSelected ? <Minus size={21} /> : <Plus size={21} />}</span>
              </span>
              {face && <span className="journey-pack" aria-hidden="true">
                <ProductImageDisplay image={face} code={item.code} lazy thumbnail />
              </span>}
            </button>
          </div>;
        })}
      </div>}

      <div className="journey-controls" role="group" aria-label={`Chuyển ảnh · ${title}`}>
        <button type="button" onClick={() => move(-1)} aria-label="Ảnh trước">
          <ArrowLeft size={17} aria-hidden /> Trước
        </button>
        <div className="journey-steps">
          {photos.map((photo, i) => <button type="button" key={photo.src} aria-label={feed ? photo.label : `Xem ${values[photo.alt]}`}
            aria-current={i === index ? "true" : undefined} onClick={() => { if ("animal" in photo) chooseAnimal(photo.animal, i); else setIndex(i); }}>
            {factory && <img src={values[photo.src]} alt="" loading="lazy" />}
            {feed ? photo.label : <span />}
          </button>)}
        </div>
        <button type="button" onClick={() => move(1)} aria-label="Ảnh tiếp theo">
          Tiếp <ArrowRight size={17} aria-hidden />
        </button>
        <button type="button" onClick={() => { setExpanded(false); setPlaying(!playing || !!selected); }}
          aria-label={playing && !selected ? "Tạm dừng chuyển ảnh" : "Tự chuyển ảnh"}>
          {playing && !selected ? <><Pause size={15} aria-hidden /> Tạm dừng</> : <><Play size={15} aria-hidden /> Tự chuyển</>}
        </button>
      </div>
      {feed && <>
        <div className="journey-choices">
          {(Object.keys(animals) as Animal[]).filter(animal => !["heo", "ga", "ngan-vit"].includes(animal)
            && products.some(p => p.animal === animal)).map(animal =>
            <Link key={animal} className="button outline" href={catalogUrl({ danhmuc: "thuc-an", vatnuoi: animal })}>{animals[animal]}</Link>)}
          <Link className="og-home-text-link" href="/san-pham">Xem tất cả sản phẩm <ArrowUpRight size={16} /></Link>
        </div>
        <div ref={panel} id="feed-selection" hidden={!selected} className="pasture" data-animal={selected}>
          {selected && <div className="pasture-panel" key={selected}>
            {products.some(p => p.animal === selected)
              ? <AnimalProducts animal={selected} products={products.filter(p => p.animal === selected)} />
              : <p>Chưa có sản phẩm cho nhóm này.</p>}
          </div>}
        </div>
      </>}
    </div>
  </section>;
}

export function HomeJourney({ content, products }: {
  content: SectionContent<"home-journey">; products: ProductCardData[];
}) {
  return <EditableSection section="home-journey" content={content}>
    {values => <div id="hanh-trinh">
      {journeyGalleries.map(gallery => <Chapter key={gallery.id} gallery={gallery}
        values={values} products={products} />)}
    </div>}
  </EditableSection>;
}
