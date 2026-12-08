"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import Link from "next/link";
import { catalogUrl } from "@/lib/catalog";
import { productImages } from "@/lib/packaging";
import { useProductCycle, type HomeProductPreview } from "./home-product-carousel";
import { ProductImageDisplay } from "./product-packaging";

const feedLinks = [["heo", "Thức ăn cho heo"], ["ga", "Thức ăn cho gà"], ["ngan-vit", "Thức ăn cho ngan/vịt"]];
const chapterDuration = 7600;

export function HomeJourney({ title, chapters, editing, products }: {
  title: string; chapters: { title: string; copy: string; photo: string; alt: string }[];
  editing: boolean; products: HomeProductPreview[];
}) {
  const section = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
  const [hovering, setHovering] = useState(false);
  const [productHovered, setProductHovered] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const chapter = chapters[active];

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReduced(preference.matches);
    const updateVisibility = () => setPageVisible(!document.hidden);
    updateMotion();
    updateVisibility();
    preference.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);

    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => {
      setInView(entry.intersectionRatio >= 0.35);
    }, { threshold: 0.35 }) : null;
    if (observer) observer.observe(element);
    else setInView(true);

    return () => {
      observer?.disconnect();
      preference.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);

  const autoplay = !editing && !paused;
  const canAdvance = autoplay && inView && pageVisible && !productHovered && !keyboardFocus;
  const advancing = canAdvance && !hovering;
  const { index: productIndex } = useProductCycle(products.length, canAdvance && active === 2, 2900);
  const product = active === 2 ? products[productIndex] : undefined;
  const [image] = productImages(product);
  const productHover = {
    onPointerEnter: (event: PointerEvent<HTMLAnchorElement>) => { if (event.pointerType === "mouse") setProductHovered(true); },
    onPointerLeave: () => setProductHovered(false),
  };
  useEffect(() => {
    if (!advancing) return;
    const timer = window.setTimeout(() => setActive((index) => (index + 1) % chapters.length), chapterDuration);
    return () => window.clearTimeout(timer);
  }, [active, advancing, chapters.length]);

  return <section ref={section} id="hanh-trinh" className="og-home-journey" aria-labelledby="home-journey-title"
    data-chapter={active} data-animate={!reduced}
    onFocusCapture={(event) => setKeyboardFocus(event.target.matches(":focus-visible"))}
    onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false); }}>
    <figure className="og-home-story-photo" data-home-reveal="photo">
      {chapters.map((item, index) => <img key={index} src={item.photo} alt={item.alt} width={1536} height={1024}
        loading="lazy" data-current={active === index} aria-hidden={active !== index} />)}
    </figure>
    {product && image && <Link key={product.slug} className="og-home-story-pack" href={`/san-pham/${product.slug}`} {...productHover}>
      <ProductImageDisplay image={image} code={product.code} lazy />
    </Link>}
    <div className="og-home-wrap og-home-story-content" onPointerEnter={(event) => {
      if (event.pointerType === "mouse") setHovering(true);
    }} onPointerLeave={() => setHovering(false)}>
      <div className="og-home-story-heading">
        <h2 id="home-journey-title" data-home-reveal="heading">{title}</h2>
        {!editing && <button className="og-home-glass og-home-motion-button og-home-journey-toggle" type="button"
          aria-label={autoplay ? "Tạm dừng tự chuyển chặng" : "Bật tự chuyển chặng"}
          data-icon={autoplay ? "pause" : "play"} onClick={() => setPaused(!paused)}>
          <span aria-hidden="true" />
        </button>}
      </div>
      <div className="og-home-story-steps" role="group" aria-label="Các chặng trong hành trình">
        {chapters.map((item, index) => <button type="button" key={index} aria-pressed={index === active}
          onClick={() => setActive(index)}>{item.title}</button>)}
      </div>
      <div className="og-home-story-progress" aria-hidden="true">
        {advancing && !reduced && <span key={active} style={{ animationDuration: chapterDuration + "ms" }} />}
      </div>
      <div className="og-home-story-detail" aria-live={autoplay ? "off" : "polite"}>
        <p key={active} className="og-home-story-copy">{chapter.copy}</p>
        {product && <Link key={product.slug} className="og-home-story-product-link" href={`/san-pham/${product.slug}`} {...productHover}>
          <strong>{product.code}</strong> · {product.name}
        </Link>}
        {active === 2 && <ul className="og-home-category-links">
          {feedLinks.map(([animal, label]) =>
            <li key={animal}><Link href={catalogUrl({ danhmuc: "thuc-an", vatnuoi: animal })}>{label}</Link></li>)}
        </ul>}
      </div>
    </div>
  </section>;
}
