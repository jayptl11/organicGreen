"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function HomeDivider({ light = false }: { light?: boolean }) {
  return (
    <div className={"og-df-divider" + (light ? " is-light" : "")} aria-hidden="true">
      <span className="og-df-divider-line" />
      <span className="og-df-divider-emblem">
        <svg viewBox="0 0 32 32" width="18" height="18" fill="none">
          <path
            d="M25.5 6.5C17.2 6.8 10.6 11.4 8.2 19.6c-.4 1.3-.6 2.6-.7 3.9 1.3-.1 2.6-.3 3.9-.7 8.2-2.4 12.8-9 13.1-17.3Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M7.5 24.5C11 20.4 15.1 16.9 20.5 13.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="og-df-divider-line" />
    </div>
  );
}

export function HomeCurveDivider() {
  return (
    <div className="og-df-curve" aria-hidden="true">
      <svg viewBox="0 0 1440 96" preserveAspectRatio="none">
        <path d="M0,0 C360,96 1080,96 1440,0 L1440,96 L0,96 Z" fill="currentColor" />
      </svg>
    </div>
  );
}

type RevealVariant = "fadeUp" | "bounce" | "fadeRight" | "flipX";

export function HomeReveal({
  variant = "fadeUp",
  delay = 0,
  className = "",
  children,
}: {
  variant?: RevealVariant;
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      setShown(true);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      setShown(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -32px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`og-df-reveal og-df-reveal-${variant}${shown ? " is-visible" : ""}${className ? ` ${className}` : ""}`}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}

export function HomeParallax({
  src,
  alt = "",
  speed = 0.24,
  className = "",
  id,
  ariaLabelledBy,
  children,
}: {
  src?: string;
  alt?: string;
  speed?: number;
  className?: string;
  id?: string;
  ariaLabelledBy?: string;
  children: ReactNode;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const bg = bgRef.current;
    if (!section || !bg) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      if (rect.bottom < -100 || rect.top > vh + 100) return;
      const progress = (rect.top + rect.height / 2 - vh / 2) / vh;
      const offset = Math.max(-72, Math.min(72, progress * 110 * speed));
      bg.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0) scale(1.16)`;
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [speed]);

  return (
    <section ref={sectionRef} id={id} className={`og-df-parallax ${className}`} aria-labelledby={ariaLabelledBy}>
      <div ref={bgRef} className="og-df-parallax-bg" aria-hidden="true">
        {src ? <img src={src} alt={alt} loading="lazy" /> : <div className="og-df-parallax-pattern" />}
      </div>
      <div className="og-df-parallax-inner">{children}</div>
    </section>
  );
}

export function HomeSlider({
  items,
  columns = 3,
  autoPlayMs = 5200,
  showDots = true,
  dark = false,
  label,
}: {
  items: ReactNode[];
  columns?: 2 | 3;
  autoPlayMs?: number;
  showDots?: boolean;
  dark?: boolean;
  label: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const [reduced, setReduced] = useState(false);
  const count = items.length;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    const el = trackRef.current;
    if (!el || !("IntersectionObserver" in window)) {
      setInView(true);
      return () => mq.removeEventListener("change", sync);
    }
    const obs = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.2 });
    obs.observe(el);
    return () => {
      obs.disconnect();
      mq.removeEventListener("change", sync);
    };
  }, []);

  const scrollToIndex = useCallback(
    (index: number) => {
      const track = trackRef.current;
      if (!track || count <= 1) return;
      const target = ((index % count) + count) % count;
      const slide = track.children[target] as HTMLElement | undefined;
      if (slide) {
        track.scrollTo({ left: slide.offsetLeft, behavior: reduced ? "auto" : "smooth" });
      }
      setActive(target);
    },
    [count, reduced],
  );

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const slides = [...track.children] as HTMLElement[];
        if (!slides.length) return;
        let closest = 0;
        let minDiff = Infinity;
        for (let i = 0; i < slides.length; i++) {
          const diff = Math.abs(slides[i].offsetLeft - track.scrollLeft);
          if (diff < minDiff) {
            minDiff = diff;
            closest = i;
          }
        }
        setActive(closest);
      });
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      track.removeEventListener("scroll", onScroll);
    };
  }, [count]);

  useEffect(() => {
    if (!autoPlayMs || paused || !inView || reduced || count <= 1) return;
    const timer = window.setInterval(() => {
      const track = trackRef.current;
      if (!track) return;
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 18;
      if (atEnd) scrollToIndex(0);
      else scrollToIndex(active + 1);
    }, autoPlayMs);
    return () => window.clearInterval(timer);
  }, [active, autoPlayMs, count, inView, paused, reduced, scrollToIndex]);

  if (!count) return null;

  return (
    <div
      className={`og-df-slider og-df-slider-cols-${columns}${dark ? " is-dark" : ""}`}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false);
      }}
    >
      <div className="og-df-slider-stage">
        {count > 1 && (
          <button
            type="button"
            className="og-df-slider-arrow og-df-slider-prev"
            aria-label="Chuyển mục trước"
            data-tooltip="Chuyển trước"
            onClick={() => scrollToIndex(active - 1)}
          >
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
        )}
        <div ref={trackRef} className="og-df-slider-track">
          {items.map((node, index) => (
            <div className="og-df-slider-slide" key={index}>
              {node}
            </div>
          ))}
        </div>
        {count > 1 && (
          <button
            type="button"
            className="og-df-slider-arrow og-df-slider-next"
            aria-label="Chuyển mục tiếp theo"
            data-tooltip="Chuyển tiếp"
            onClick={() => scrollToIndex(active + 1)}
          >
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        )}
      </div>
      {showDots && count > 1 && (
        <div className="og-df-slider-dots" role="tablist" aria-label={`Chọn trang trong ${label}`}>
          {items.map((_, index) => (
            <button
              key={index}
              type="button"
              role="tab"
              aria-selected={index === active}
              aria-label={`Đi tới mục ${index + 1}`}
              className={index === active ? "is-active" : undefined}
              onClick={() => scrollToIndex(index)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
