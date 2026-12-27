"use client";

import { useState } from "react";
import { getImageProps } from "next/image";
import { motion, useReducedMotion } from "motion/react";
import type { Product, ProductImage } from "@/lib/catalog";
import { packagingArtwork, productImages } from "@/lib/packaging";

type Pack = Pick<Product, "code" | "image_url" | "images"> & Partial<Pick<Product, "category">>;
const sides = { front: "Mặt trước", back: "Mặt sau" } as const;

function canResize(url: string) {
  if (/^\/assets\/[a-z0-9/_-]+\.(webp|png|jpg)$/i.test(url)) return true;
  const configured = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configured) return false;
  try {
    const src = new URL(url);
    return src.origin === new URL(configured).origin && !src.search && !src.hash &&
      /^\/storage\/v1\/object\/public\/product-images\/[a-z0-9_-]+\.(webp|png|jpg)$/i.test(src.pathname);
  } catch { return false; }
}

export function ProductImageDisplay({ image, code, lazy = false, thumbnail = false }: {
  image: ProductImage; code: string; lazy?: boolean; thumbnail?: boolean;
}) {
  const print = image.crop ? packagingArtwork(image.url) : null;
  const loading: "lazy" | "eager" = lazy ? "lazy" : "eager";
  const alt = image.view === "photo" ? `Ảnh sản phẩm ${code}` : `${sides[image.view]} bao bì ${code}`;
  const sized = thumbnail && canResize(image.url) ? getImageProps({ src: image.url, alt, loading, width: print?.width ?? 480,
    height: print?.height ?? 480, sizes: print ? "(max-width: 700px) 68vw, 540px" : "(max-width: 700px) 42vw, 320px" }).props : null;
  const source = { src: sized?.src ?? image.url, srcSet: sized?.srcSet, sizes: sized?.sizes, alt, loading, decoding: "async" as const };
  if (!print && image.view === "photo") return <img {...source} className="og-product-photo" data-image-view="photo" />;

  const start = print?.edges[image.crop === "back" ? 2 : 0] ?? 0;
  const end = print?.edges[image.crop === "back" ? 3 : 1] ?? 1;
  const faceWidth = end - start;
  const faceHeight = print ? print.bottom - print.top : 1;

  return <span className={"og-pack" + (image.view === "photo" ? " og-pack-flat" : "")}>
    <span className="og-pack-shape" style={{ backgroundColor: print?.paper }}>
      <span className={print ? "og-pack-print" : "og-pack-print og-pack-print-single"}>
        <img {...source} width={print?.width} height={print?.height}
          style={print ? {
            width: `${100 * print.width / faceWidth}%`, height: `${100 * print.height / faceHeight}%`,
            left: `${-100 * start / faceWidth}%`, top: `${-100 * print.top / faceHeight}%`,
          } : undefined} />
      </span>
    </span>
  </span>;
}

export function ProductPicture({ item, lazy = false, thumbnail = false }: { item: Pack; lazy?: boolean; thumbnail?: boolean }) {
  const [image] = productImages(item);
  return image ? <ProductImageDisplay image={image} code={item.code} lazy={lazy} thumbnail={thumbnail} /> :
    <span className="dim">Chưa có ảnh sản phẩm</span>;
}

export function ProductPackGallery({ images, code, reveal = false }: { images: ProductImage[]; code: string; reveal?: boolean }) {
  const [active, setActive] = useState(0);
  const image = images[active] ?? images[0];
  if (!image) return null;

  const front = images.findIndex((entry) => entry.view === "front");
  const back = images.findIndex((entry) => entry.view === "back");
  const flip = code.toUpperCase() === "1101S" && front !== -1 && back !== -1 && (active === front || active === back);

  return <div className="og-pack-gallery">
    {flip ? <ProductPackFlip front={images[front]} back={images[back]} code={code} showBack={active === back} reveal={reveal} /> :
      <div className="og-pack-gallery-view" data-home-reveal={reveal ? "pack" : undefined}><ProductImageDisplay image={image} code={code} /></div>}
    <div className="og-pack-gallery-actions">
      {images.length > 1 && <div className="og-pack-sides" role="group" aria-label="Ảnh sản phẩm">
        {images.map(({ view }, index) => {
          const label = view === "photo" ? `Ảnh ${index + 1}` : sides[view];
          const repeated = view !== "photo" && images.some((entry, other) => other !== index && entry.view === view);
          return <button key={index} type="button" aria-label={repeated ? `${label}, ảnh ${index + 1}` : undefined}
            aria-pressed={active === index} onClick={() => setActive(index)}>{label}</button>;
        })}
      </div>}
      <a className="og-pack-original" href={image.url} target="_blank" rel="noopener noreferrer">
        {image.crop ? "Xem nhãn gốc" : "Xem ảnh gốc"} <span aria-hidden="true">↗</span>
      </a>
    </div>
  </div>;
}

function ProductPackFlip({ front, back, code, showBack, reveal }: { front: ProductImage; back: ProductImage; code: string; showBack: boolean; reveal: boolean }) {
  const reduceMotion = useReducedMotion();
  return <div className="og-pack-gallery-view og-pack-perspective" data-home-reveal={reveal ? "pack" : undefined}>
    <motion.div className="og-pack-rotor" initial={false} animate={{ rotateY: showBack ? 180 : 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.48, ease: [0.22, 0.68, 0.25, 1] }}>
      <div className="og-pack-face" aria-hidden={showBack}><ProductImageDisplay image={front} code={code} /></div>
      <div className="og-pack-face og-pack-face-back" aria-hidden={!showBack}><ProductImageDisplay image={back} code={code} /></div>
    </motion.div>
  </div>;
}
