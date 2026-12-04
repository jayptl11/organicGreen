"use client";

import { useState } from "react";
import type { Product } from "@/lib/catalog";
import { packagingArtwork } from "@/lib/packaging";

type Pack = Pick<Product, "code" | "image_url">;
const sides = { front: "Mặt trước", back: "Mặt sau" } as const;
type Side = keyof typeof sides;

export function ProductPicture({ item, lazy = false, side = "front" }: { item: Pack; lazy?: boolean; side?: Side }) {
  if (!item.image_url) return <span className="dim">Chưa có ảnh sản phẩm</span>;
  const print = packagingArtwork(item.image_url);
  const loading = lazy ? "lazy" : "eager";
  if (!print) return <img src={item.image_url} alt={"Bao bì " + item.code} loading={loading} />;

  const [frontStart, frontEnd, backStart, backEnd] = print.edges;
  const start = side === "front" ? frontStart : backStart;
  const end = side === "front" ? frontEnd : backEnd;
  const faceWidth = end - start;
  const faceHeight = print.bottom - print.top;

  return <span className="og-pack">
    <span className="og-pack-shape" style={{ backgroundColor: print.paper }}>
      <span className="og-pack-print">
        <img src={item.image_url} width={print.width} height={print.height} loading={loading}
          alt={`${sides[side]} bao bì ${item.code}`}
          style={{
            width: `${100 * print.width / faceWidth}%`, height: `${100 * print.height / faceHeight}%`,
            left: `${-100 * start / faceWidth}%`, top: `${-100 * print.top / faceHeight}%`,
          }} />
      </span>
    </span>
  </span>;
}

export function ProductPackGallery({ item }: { item: Pack }) {
  const [side, setSide] = useState<Side>("front");
  return <div className="og-pack-gallery">
    <div className="og-pack-gallery-view"><ProductPicture item={item} side={side} /></div>
    <div className="og-pack-gallery-actions">
      <div className="og-pack-sides" role="group" aria-label="Mặt bao bì">
        {(Object.keys(sides) as Side[]).map((face) => <button key={face} type="button" aria-pressed={side === face}
          onClick={() => setSide(face)}>{sides[face]}</button>)}
      </div>
      {item.image_url && <a className="og-pack-original" href={item.image_url} target="_blank" rel="noopener noreferrer">Xem nhãn gốc <span aria-hidden="true">↗</span></a>}
    </div>
  </div>;
}
