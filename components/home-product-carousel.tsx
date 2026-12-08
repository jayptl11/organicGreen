"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Product } from "@/lib/catalog";
import { productImages } from "@/lib/packaging";
import { MotionLink } from "./motion-link";
import { ProductPackGallery, ProductPicture } from "./product-packaging";

export type HomeProductPreview = Pick<Product, "code" | "name" | "slug" | "image_url" | "images" | "group_name">;
const rotationDuration = 4000;

function isProductControl(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest("a, button")) && !target.closest(".og-home-cycle-controls");
}

export function useProductCycle(count: number, advancing: boolean, duration = rotationDuration) {
  const [position, setPosition] = useState(0);
  const index = count ? position % count : 0;
  useEffect(() => {
    if (!advancing || count < 2) return;
    const timer = window.setTimeout(() => setPosition((current) => (current + 1) % count), duration);
    return () => window.clearTimeout(timer);
  }, [advancing, count, duration, index]);
  function move(offset: number) {
    if (count > 1) setPosition((current) => (current + offset + count) % count);
  }
  return { index, move };
}

export function HomeProductCarousel({ products, finder = false }: { products: HomeProductPreview[]; finder?: boolean }) {
  const section = useRef<HTMLElement>(null);
  const releaseTouch = useRef<number | undefined>(undefined);
  const [visible, setVisible] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touchPause, setTouchPause] = useState(false);
  const [paused, setPaused] = useState(false);
  const canRotate = products.length > 1;
  const advancing = canRotate && visible && tabVisible && !hovered && !focused && !touchPause && !paused;
  const { index, move } = useProductCycle(products.length, advancing);
  const product = products[index];

  useEffect(() => {
    const element = section.current;
    if (!canRotate || !element) return;
    const updateVisibility = () => setTabVisible(!document.hidden);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting && entry.intersectionRatio >= 0.15);
    }, { threshold: 0.15 }) : null;
    if (observer) observer.observe(element);
    else setVisible(true);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", updateVisibility);
      window.clearTimeout(releaseTouch.current);
    };
  }, [canRotate]);

  if (!product) return null;
  const href = `/san-pham/${product.slug}`;
  const images = productImages(product);
  const controls = canRotate && <div className="og-home-cycle-controls" role="group" aria-label="Chuyển sản phẩm">
    <button type="button" className="og-home-glass" aria-label="Sản phẩm trước" onClick={() => move(-1)}>
      <ChevronLeft size={19} aria-hidden="true" />
    </button>
    <span className="og-home-cycle-position">{index + 1} / {products.length}</span>
    <button type="button" className="og-home-glass" aria-label="Sản phẩm tiếp theo" onClick={() => move(1)}>
      <ChevronRight size={19} aria-hidden="true" />
    </button>
    <button type="button" className="og-home-glass" aria-label={paused ? "Bật tự chuyển sản phẩm" : "Tạm dừng tự chuyển sản phẩm"}
      onClick={() => setPaused(!paused)}>
      {paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
    </button>
  </div>;
  return <section ref={section} id={finder ? undefined : "san-pham-noi-bat"} data-product={product.code}
    className={finder ? "og-home-finder-preview" : "og-home-spotlight og-home-section"}
    aria-label={finder ? "Xem nhanh sản phẩm" : undefined}
    aria-labelledby={finder ? undefined : "home-spotlight-title"}
    data-home-reveal={finder ? "card" : undefined}
    onPointerOver={(event) => { if (event.pointerType === "mouse") setHovered(isProductControl(event.target)); }}
    onPointerLeave={() => setHovered(false)}
    onPointerDownCapture={(event) => {
      if (!canRotate || event.pointerType === "mouse" || !isProductControl(event.target)) return;
      setTouchPause(true);
      window.clearTimeout(releaseTouch.current);
      releaseTouch.current = window.setTimeout(() => setTouchPause(false), 4000);
    }}
    onFocusCapture={(event) => setFocused(event.target.matches(":focus-visible"))}
    onBlurCapture={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    }}>
    {finder ? <>
      <div className="og-home-finder-product" key={product.slug}>
        <div className="og-home-finder-product-copy">
          <p className="og-home-finder-code">{product.code}</p>
          <h3>{product.name}</h3>
          <Link className="og-home-text-link" href={href}>Xem chi tiết</Link>
        </div>
        {images.length > 0 && <div className="og-home-finder-pack"><ProductPicture item={product} lazy /></div>}
      </div>
      {controls}
    </> : <div className="og-home-wrap og-home-spotlight-grid">
      <div className="og-home-spotlight-copy">
        <div className="og-home-spotlight-product" key={product.slug}>
          <p className="og-home-eyebrow">{product.group_name || "Sản phẩm"} · {product.code}</p>
          <h2 id="home-spotlight-title">{product.name}</h2>
          <MotionLink className="button" href={href}>Xem chi tiết <span aria-hidden="true">↗</span></MotionLink>
        </div>
        {controls}
      </div>
      {images.length > 0 && <div className="og-home-spotlight-pack">
        <ProductPackGallery key={product.slug} images={images} code={product.code} />
      </div>}
    </div>}
  </section>;
}
