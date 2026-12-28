"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn } from "lucide-react";
import Image from "next/image";
import { HomeDivider, HomeReveal } from "./home-effects";

export type HomeAwardItem = {
  id: string;
  badge: string;
  title: string;
  issuer: string;
  detail: string;
  image: string;
  width: number;
  height: number;
  alt: string;
};

const awards: HomeAwardItem[] = [
  {
    id: "qcvn-nam-thanh",
    badge: "QCVN 01-183:2016",
    title: "Chứng nhận hợp quy thức ăn chăn nuôi",
    issuer: "Văn phòng Chứng nhận Chất lượng (BQC)",
    detail: "Sản phẩm thức ăn chăn nuôi cho gia súc, gia cầm nhãn hiệu WINWIN — Công ty TNHH Sản xuất và Thương mại Nam Thành (Số HQ.01.0158).",
    image: "/assets/awards/chung-nhan-hop-quy-qcvn-nam-thanh.webp",
    width: 960,
    height: 1294,
    alt: "Giấy chứng nhận hợp quy QCVN 01-183:2016/BNNPTNT sản phẩm thức ăn chăn nuôi WINWIN của Công ty TNHH Sản xuất và Thương mại Nam Thành",
  },
  {
    id: "attp-organic-green",
    badge: "An toàn thực phẩm",
    title: "Cơ sở đủ điều kiện An toàn thực phẩm",
    issuer: "Chi cục Chăn nuôi và Thú y Hà Nội",
    detail: "Chứng nhận cơ sở đủ điều kiện an toàn thực phẩm cho Nhà máy sản xuất — Công ty Cổ phần Thực phẩm Organic Green (Số 07/2020/NNPTNT-HN).",
    image: "/assets/awards/chung-nhan-attp-organic-green.webp",
    width: 960,
    height: 1293,
    alt: "Giấy chứng nhận cơ sở đủ điều kiện an toàn thực phẩm của Nhà máy sản xuất Công ty Cổ phần Thực phẩm Organic Green",
  },
  {
    id: "ocop-thit-san-vai",
    badge: "OCOP 4 sao",
    title: "Thịt sấn vai Organic Green",
    issuer: "UBND Thành phố Hà Nội",
    detail: "Giấy chứng nhận sản phẩm OCOP đạt 4 sao — Mã số 01-279-19-2020, Quyết định 560/QĐ-UBND, Công ty TNHH Thực phẩm sạch Organic Green.",
    image: "/assets/awards/chung-nhan-ocop-4-sao-thit-san-vai.webp",
    width: 960,
    height: 1293,
    alt: "Giấy chứng nhận OCOP 4 sao của UBND Thành phố Hà Nội cho sản phẩm Thịt sấn vai Organic Green",
  },
  {
    id: "ocop-thit-ga",
    badge: "OCOP 4 sao",
    title: "Thịt gà Organic Green",
    issuer: "UBND Thành phố Hà Nội",
    detail: "Giấy chứng nhận sản phẩm OCOP đạt 4 sao — Mã số 01-279-20-2020, Quyết định 560/QĐ-UBND, Công ty TNHH Thực phẩm sạch Organic Green.",
    image: "/assets/awards/chung-nhan-ocop-4-sao-thit-ga.webp",
    width: 960,
    height: 1293,
    alt: "Giấy chứng nhận OCOP 4 sao của UBND Thành phố Hà Nội cho sản phẩm Thịt gà Organic Green",
  },
  {
    id: "ocop-thit-ba-chi",
    badge: "OCOP 4 sao",
    title: "Thịt ba chỉ Organic Green",
    issuer: "UBND Thành phố Hà Nội",
    detail: "Giấy chứng nhận sản phẩm OCOP đạt 4 sao — Mã số 01-279-16-2020, Quyết định 560/QĐ-UBND, Công ty TNHH Thực phẩm sạch Organic Green.",
    image: "/assets/awards/chung-nhan-ocop-4-sao-thit-ba-chi.webp",
    width: 960,
    height: 1277,
    alt: "Giấy chứng nhận OCOP 4 sao của UBND Thành phố Hà Nội cho sản phẩm Thịt ba chỉ Organic Green",
  },
];

const count = awards.length;
const loopSlides = [0, 1, 2].flatMap((copy) =>
  awards.map((item, awardIndex) => ({
    key: `${copy}-${item.id}`,
    awardIndex,
    item,
  })),
);

function AwardLightbox({
  index,
  onSelect,
  onClose,
}: {
  index: number;
  onSelect: (next: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  const item = awards[index];

  const step = useCallback(
    (delta: number) => {
      onSelect((index + delta + count) % count);
    },
    [index, onSelect],
  );

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        step(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        step(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [step]);

  return (
    <dialog
      ref={dialog}
      className="og-awards-lightbox"
      aria-labelledby="award-lightbox-title"
      onClose={onClose}
      onPointerDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (!pressedBackdrop.current || event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        ) {
          dialog.current?.close();
        }
      }}
    >
      <div className="og-awards-lightbox-head">
        <div className="og-awards-lightbox-meta">
          <span className="og-awards-lightbox-badge">{item.badge}</span>
          <span className="og-awards-lightbox-count">
            {index + 1} / {count}
          </span>
        </div>
        <button
          type="button"
          className="og-awards-lightbox-close"
          aria-label="Đóng cửa sổ xem chứng nhận"
          onClick={() => dialog.current?.close()}
        >
          <X size={22} aria-hidden="true" />
        </button>
      </div>

      <div className="og-awards-lightbox-stage">
        <button
          type="button"
          className="og-awards-lightbox-nav is-prev"
          aria-label="Chuyển chứng nhận trước"
          data-tooltip="Chuyển trước"
          onClick={() => step(-1)}
        >
          <ChevronLeft size={24} aria-hidden="true" />
        </button>

        <figure className="og-awards-lightbox-figure">
          <img src={item.image} alt={item.alt} width={item.width} height={item.height} />
        </figure>

        <button
          type="button"
          className="og-awards-lightbox-nav is-next"
          aria-label="Chuyển chứng nhận tiếp theo"
          data-tooltip="Chuyển tiếp"
          onClick={() => step(1)}
        >
          <ChevronRight size={24} aria-hidden="true" />
        </button>
      </div>

      <div className="og-awards-lightbox-caption">
        <h3 id="award-lightbox-title">{item.title}</h3>
        <p className="og-awards-lightbox-issuer">{item.issuer}</p>
        <p className="og-awards-lightbox-detail">{item.detail}</p>
      </div>
    </dialog>
  );
}

export function HomeAwardsSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);

  const [trackIndex, setTrackIndex] = useState(count);
  const [visibleCount, setVisibleCount] = useState(1);
  const [animated, setAnimated] = useState(true);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);

  const activeDot = ((trackIndex % count) + count) % count;

  useEffect(() => {
    const carousel = carouselRef.current;
    if (!carousel) return;
    const measure = () => {
      const visible = Number(getComputedStyle(carousel).getPropertyValue("--award-visible"));
      if (visible > 0) setVisibleCount(visible);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(carousel);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);

    const el = sectionRef.current;
    if (!el || !("IntersectionObserver" in window)) {
      return () => mq.removeEventListener("change", sync);
    }
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      mq.removeEventListener("change", sync);
    };
  }, []);

  const normalizeTrack = useCallback((current: number) => {
    if (current >= count * 2) {
      setAnimated(false);
      setTrackIndex(current - count);
    } else if (current < count) {
      setAnimated(false);
      setTrackIndex(current + count);
    }
  }, []);

  // Re-enable smooth transition right after a silent infinite-loop reset
  useEffect(() => {
    if (animated) return;
    let frame2 = 0;
    const frame1 = window.requestAnimationFrame(() => {
      frame2 = window.requestAnimationFrame(() => setAnimated(true));
    });
    return () => {
      window.cancelAnimationFrame(frame1);
      window.cancelAnimationFrame(frame2);
    };
  }, [animated]);

  // Safety fallback in case transitionend doesn't fire (e.g. background tab or reduced motion)
  useEffect(() => {
    if (trackIndex >= count && trackIndex < count * 2) return;
    const timer = window.setTimeout(() => normalizeTrack(trackIndex), reduced ? 20 : 720);
    return () => window.clearTimeout(timer);
  }, [trackIndex, reduced, normalizeTrack]);

  const stepCarousel = useCallback(
    (delta: number) => {
      setAnimated(!reduced);
      setTrackIndex((current) => {
        const next = current + delta;
        if (next > count * 2 + 1 || next < 1) return current;
        return next;
      });
    },
    [reduced],
  );

  const goToAward = useCallback(
    (awardIndex: number) => {
      setAnimated(!reduced);
      setTrackIndex(count + awardIndex);
    },
    [reduced],
  );

  useEffect(() => {
    if (paused || !inView || reduced || selected !== null) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && !carouselRef.current?.contains(document.activeElement)) stepCarousel(1);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [paused, inView, reduced, selected, stepCarousel]);

  const openAward = (index: number, button: HTMLButtonElement) => {
    triggerRef.current = button;
    setSelected(index);
  };

  const closeAward = () => {
    setSelected(null);
    triggerRef.current?.focus({ preventScroll: true });
  };

  return (
    <section
      ref={sectionRef}
      id="giai-thuong-chung-nhan"
      className="og-df-awards og-home-section"
      aria-labelledby="home-awards-title"
    >
      <div className="og-home-wrap">
        <HomeReveal variant="fadeUp" className="og-df-section-head is-light">
          <h2 id="home-awards-title">Chứng nhận</h2>
          <HomeDivider light />
          <p>
            Các giấy chứng nhận đã cấp cho Nam Thành và Organic Green.
          </p>
        </HomeReveal>

        <div
          ref={carouselRef}
          className="og-awards-carousel"
          role="region"
          aria-roledescription="carousel"
          aria-label="Danh sách giải thưởng và chứng nhận"
          onPointerEnter={() => setPaused(true)}
          onPointerLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
          }}
        >
          <button
            type="button"
            className="og-awards-arrow is-prev"
            aria-label="Chuyển chứng nhận trước"
            data-tooltip="Chuyển trước"
            onClick={() => stepCarousel(-1)}
          >
            <ChevronLeft size={22} aria-hidden="true" />
          </button>

          <div
            className="og-awards-viewport"
            onTouchStart={(event) => {
              swipedRef.current = false;
              const touch = event.touches[0];
              swipeRef.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
              setPaused(true);
            }}
            onTouchCancel={() => {
              swipeRef.current = null;
              setPaused(false);
            }}
            onTouchEnd={(event) => {
              const start = swipeRef.current;
              swipeRef.current = null;
              setPaused(false);
              if (!start || event.touches.length) return;
              const touch = event.changedTouches[0];
              const dx = touch.clientX - start.x;
              const dy = touch.clientY - start.y;
              if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
              swipedRef.current = true;
              stepCarousel(dx < 0 ? 1 : -1);
            }}
            onClickCapture={(event) => {
              if (swipedRef.current && event.detail > 0) {
                swipedRef.current = false;
                event.preventDefault();
                event.stopPropagation();
              }
            }}
          >
            <div
              className={"og-awards-track" + (animated ? " is-animated" : "")}
              style={{ "--award-index": trackIndex } as CSSProperties}
              onTransitionEnd={(event) => {
                if (event.target === event.currentTarget && event.propertyName === "transform") {
                  normalizeTrack(trackIndex);
                }
              }}
            >
              {loopSlides.map(({ key, awardIndex, item }, index) => (
                <div className="og-awards-slide" key={key} inert={index < trackIndex || index >= trackIndex + visibleCount}>
                  <button
                    type="button"
                    className="og-df-award-card"
                    aria-haspopup="dialog"
                    aria-label={`Xem phóng to ${item.title}`}
                    onClick={(event) => openAward(awardIndex, event.currentTarget)}
                  >
                    <span className="og-df-award-frame">
                      <Image
                        src={item.image}
                        sizes="(max-width: 560px) 84vw, (max-width: 760px) 42vw, (max-width: 1080px) 29vw, 285px"
                        alt={item.alt}
                        width={item.width}
                        height={item.height}
                        loading="lazy"
                      />
                      <span className="og-df-award-zoom" aria-hidden="true">
                        <ZoomIn size={15} /> Xem rõ
                      </span>
                    </span>
                    <span className="og-df-award-info">
                      <span className="og-df-award-badge">{item.badge}</span>
                      <strong className="og-df-award-title">{item.title}</strong>
                      <span className="og-df-award-issuer">{item.issuer}</span>
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="og-awards-arrow is-next"
            aria-label="Chuyển chứng nhận tiếp theo"
            data-tooltip="Chuyển tiếp"
            onClick={() => stepCarousel(1)}
          >
            <ChevronRight size={22} aria-hidden="true" />
          </button>

          <div className="og-awards-dots" role="tablist" aria-label="Chọn chứng nhận">
            {awards.map((item, index) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={index === activeDot}
                aria-label={`Xem chứng nhận ${index + 1}: ${item.title}`}
                className={index === activeDot ? "is-active" : undefined}
                onClick={() => goToAward(index)}
              />
            ))}
          </div>
        </div>

        <p className="og-df-awards-hint">Nhấn vào từng chứng nhận để phóng to và xem rõ nội dung chi tiết.</p>
      </div>

      {selected !== null && (
        <AwardLightbox index={selected} onSelect={setSelected} onClose={closeAward} />
      )}
    </section>
  );
}
