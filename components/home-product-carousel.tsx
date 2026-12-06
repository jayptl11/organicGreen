"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Product } from "@/lib/catalog";
import { productImages } from "@/lib/packaging";
import { MotionLink } from "./motion-link";
import { ProductPackGallery, ProductPicture } from "./product-packaging";

export type HomeProductPreview = Pick<Product, "code" | "name" | "slug" | "image_url" | "images" | "group_name">;

function isProductControl(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest("a, button"));
}

export function useProductCycle(count: number, advancing: boolean, duration = 5000) {
  const [position, setPosition] = useState(0);
  const index = count ? position % count : 0;
  useEffect(() => {
    if (!advancing || count < 2) return;
    const timer = window.setTimeout(() => setPosition((current) => (current + 1) % count), duration);
    return () => window.clearTimeout(timer);
  }, [advancing, count, duration, index]);
  return index;
}

export function HomeProductCarousel({ products, finder = false }: { products: HomeProductPreview[]; finder?: boolean }) {
  const section = useRef<HTMLElement>(null);
  const releaseTouch = useRef<number | undefined>(undefined);
  const [visible, setVisible] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touchPause, setTouchPause] = useState(false);
  const canRotate = products.length > 1;
  const index = useProductCycle(products.length, visible && tabVisible && !hovered && !focused && !touchPause);
  const product = products[index];

  useEffect(() => {
    const element = section.current;
    if (!canRotate || !element) return;
    const updateVisibility = () => setTabVisible(!document.hidden);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting && entry.intersectionRatio >= 0.25);
    }, { threshold: 0.25 }) : null;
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
  return <section ref={section} data-product={product.code}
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
      releaseTouch.current = window.setTimeout(() => setTouchPause(false), 9000);
    }}
    onFocusCapture={() => setFocused(true)}
    onBlurCapture={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    }}>
    {finder ? <div className="og-home-finder-product" key={product.slug}>
      <div className="og-home-finder-product-copy">
        <p className="og-home-finder-code">{product.code}</p>
        <h3>{product.name}</h3>
        <Link className="og-home-text-link" href={href}>Xem chi tiết</Link>
      </div>
      {images.length > 0 && <div className="og-home-finder-pack"><ProductPicture item={product} lazy /></div>}
    </div> : <div className="og-home-wrap og-home-spotlight-grid" key={product.slug}>
      <div className="og-home-spotlight-copy">
        <p className="og-home-eyebrow">{product.group_name || "Sản phẩm"} · {product.code}</p>
        <h2 id="home-spotlight-title">{product.name}</h2>
        <MotionLink className="button" href={href}>Xem chi tiết <span aria-hidden="true">↗</span></MotionLink>
      </div>
      {images.length > 0 && <div className="og-home-spotlight-pack">
        <ProductPackGallery images={images} code={product.code} reveal />
      </div>}
    </div>}
  </section>;
}
