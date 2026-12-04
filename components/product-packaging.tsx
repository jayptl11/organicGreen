"use client";

import { useState } from "react";
import type { Product, ProductImage } from "@/lib/catalog";
import { packagingArtwork, productImages } from "@/lib/packaging";

type Pack = Pick<Product, "code" | "image_url" | "images">;
const sides = { front: "Mặt trước", back: "Mặt sau" } as const;

export function ProductImageDisplay({ image, code, lazy = false }: { image: ProductImage; code: string; lazy?: boolean }) {
  const print = image.crop ? packagingArtwork(image.url) : null;
  const loading = lazy ? "lazy" : "eager";
  const alt = image.view === "photo" ? `Ảnh sản phẩm ${code}` : `${sides[image.view]} bao bì ${code}`;
  if (!print && image.view === "photo") return <img src={image.url} alt={alt} loading={loading} />;

  const start = print?.edges[image.crop === "back" ? 2 : 0] ?? 0;
  const end = print?.edges[image.crop === "back" ? 3 : 1] ?? 1;
  const faceWidth = end - start;
  const faceHeight = print ? print.bottom - print.top : 1;

  return <span className={"og-pack" + (image.view === "photo" ? " og-pack-flat" : "")}>
    <span className="og-pack-shape" style={{ backgroundColor: print?.paper }}>
      <span className={print ? "og-pack-print" : "og-pack-print og-pack-print-single"}>
        <img src={image.url} width={print?.width} height={print?.height} loading={loading} alt={alt}
          style={print ? {
            width: `${100 * print.width / faceWidth}%`, height: `${100 * print.height / faceHeight}%`,
            left: `${-100 * start / faceWidth}%`, top: `${-100 * print.top / faceHeight}%`,
          } : undefined} />
      </span>
    </span>
  </span>;
}

export function ProductPicture({ item, lazy = false }: { item: Pack; lazy?: boolean }) {
  const [image] = productImages(item);
  return image ? <ProductImageDisplay image={image} code={item.code} lazy={lazy} /> :
    <span className="dim">Chưa có ảnh sản phẩm</span>;
}

export function ProductPackGallery({ images, code }: { images: ProductImage[]; code: string }) {
  const [active, setActive] = useState(0);
  const image = images[active] ?? images[0];
  if (!image) return null;

  return <div className="og-pack-gallery">
    <div className="og-pack-gallery-view"><ProductImageDisplay image={image} code={code} /></div>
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
