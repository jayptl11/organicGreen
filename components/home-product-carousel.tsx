"use client";

import Link from "next/link";
import { ChevronRight, Rotate3D } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Product } from "@/lib/catalog";
import { productImages } from "@/lib/packaging";
import { ProductImageDisplay } from "./product-packaging";

export type HomeProductPreview = Pick<Product, "code" | "name" | "slug" | "image_url" | "images" | "group_name">;
const rotationDuration = 4000;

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

export function FeaturedProductCard({ product }: { product: HomeProductPreview }) {
  const images = productImages(product);
  const [side, setSide] = useState(0);
  const drag = useRef<number | null>(null);
  const turnable = images.length > 1;
  const href = `/san-pham/${product.slug}`;
  const turn = () => setSide(current => current === 0 ? 1 : 0);
  const picture = images.length ? <span className="pasture-rotor" data-back={side === 1}>
    {images.slice(0,2).map((image,index) =>
      <span className="pasture-face" key={index} aria-hidden={side !== index}>
        <ProductImageDisplay image={image} code={product.code} thumbnail />
      </span>)}
  </span> : <span className="dim">Chưa có ảnh</span>;
  return <article className="pasture-card">
    {turnable ? <button className="pasture-pack" type="button" onClick={turn} aria-pressed={side === 1}
      aria-label={`Xoay bao ${product.code}`}
      onPointerDown={event => {
        if (event.pointerType !== "mouse") return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = event.clientX;
      }}
      onPointerMove={event => {
        if (drag.current === null) return;
        const distance = Math.max(-75,Math.min(75,event.clientX-drag.current));
        event.currentTarget.style.setProperty("--drag",distance+"deg");
      }}
      onLostPointerCapture={event => {
        drag.current = null;
        event.currentTarget.style.removeProperty("--drag");
      }}>
      {picture}
      <span className="pasture-flip"><Rotate3D size={17} />{side ? "Mặt trước" : "Mặt sau"}</span>
    </button> : <Link className="pasture-pack" href={href}>{picture}</Link>}
    <Link className="pasture-info" href={href}>
      <strong>{product.code}</strong>
      <span>{product.name}</span>
      <ChevronRight size={20} aria-hidden="true" />
    </Link>
  </article>;
}
