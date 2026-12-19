"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

type PhotoItem = { src: string; alt: string };

export function PhotoGallery({ photos, eager = false }: { photos: PhotoItem[]; eager?: boolean }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const [retries, setRetries] = useState<Record<string, number>>({});
  const dialogRef = useRef<HTMLDialogElement>(null);
  const gallery = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const failedBeforeHydration = [...(gallery.current?.querySelectorAll<HTMLImageElement>("img[data-photo-source]") ?? [])]
      .filter(image => image.complete && image.naturalWidth === 0)
      .map(image => image.dataset.photoSource!);
    if (failedBeforeHydration.length) setFailed(current => ({ ...current,
      ...Object.fromEntries(failedBeforeHydration.map(src => [src, true])) }));
  }, [photos, retries]);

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
    <div className={gridClass} ref={gallery}>
      {photos.map((photo, index) => <figure key={photo.src}>
        {failed[photo.src] ? <div className="post-photo-error" role="status"><p>Không tải được ảnh này.</p>
          <button type="button" className="button outline" onClick={() => {
            setRetries(current => ({ ...current, [photo.src]: (current[photo.src] ?? 0) + 1 }));
            setFailed(current => ({ ...current, [photo.src]: false }));
          }}>Tải lại ảnh</button></div> : <button type="button" className="post-photo-trigger" onClick={() => setActiveIndex(index)}
          aria-label={`Xem phóng to ${photo.alt}`}>
          <img src={retries[photo.src] ? `${photo.src}${photo.src.includes("?") ? "&" : "?"}lan=${retries[photo.src]}` : photo.src}
            alt={photo.alt} loading={eager ? "eager" : "lazy"} data-photo-source={photo.src}
            onError={() => setFailed(current => ({ ...current, [photo.src]: true }))} />
        </button>}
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
