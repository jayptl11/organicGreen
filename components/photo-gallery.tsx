"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

type PhotoItem = { src: string; alt: string };

export function PhotoGallery({ photos }: { photos: PhotoItem[] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activeIndex !== null) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [activeIndex]);

  useEffect(() => {
    if (activeIndex === null || photos.length <= 1) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "ArrowRight") setActiveIndex((i) => (i === null ? null : (i + 1) % photos.length));
      if (event.key === "ArrowLeft") setActiveIndex((i) => (i === null ? null : (i - 1 + photos.length) % photos.length));
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, photos.length]);

  if (!photos.length) return null;
  const gridClass = photos.length === 1 ? "post-photos" : photos.length === 3 ? "post-photos multiple count-3" : "post-photos multiple";
  const current = activeIndex !== null ? photos[activeIndex] : null;

  return <>
    <div className={gridClass}>
      {photos.map((photo, index) => <figure key={photo.src}>
        <button type="button" className="post-photo-trigger" onClick={() => setActiveIndex(index)}
          aria-label={`Xem phóng to ${photo.alt}`}>
          <img src={photo.src} alt={photo.alt} loading="lazy" />
        </button>
      </figure>)}
    </div>
    <dialog ref={dialogRef} className="photo-lightbox" aria-label="Xem ảnh phóng to"
      onClose={() => setActiveIndex(null)}
      onClick={(event) => { if (event.target === dialogRef.current) setActiveIndex(null); }}>
      {current && <div className="photo-lightbox-inner">
        <button type="button" className="photo-lightbox-close" aria-label="Đóng ảnh" onClick={() => setActiveIndex(null)}>
          <X size={22} aria-hidden="true" />
        </button>
        {photos.length > 1 && <button type="button" className="photo-lightbox-nav photo-lightbox-prev" aria-label="Ảnh trước"
          onClick={() => setActiveIndex((i) => (i === null ? 0 : (i - 1 + photos.length) % photos.length))}>
          <ChevronLeft size={24} aria-hidden="true" />
        </button>}
        <img src={current.src} alt={current.alt} />
        {photos.length > 1 && <button type="button" className="photo-lightbox-nav photo-lightbox-next" aria-label="Ảnh sau"
          onClick={() => setActiveIndex((i) => (i === null ? 0 : (i + 1) % photos.length))}>
          <ChevronRight size={24} aria-hidden="true" />
        </button>}
        {photos.length > 1 && <p className="photo-lightbox-counter">{(activeIndex ?? 0) + 1} / {photos.length}</p>}
      </div>}
    </dialog>
  </>;
}
