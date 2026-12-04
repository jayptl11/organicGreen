"use client";

import { useEffect, useRef, useState } from "react";

export function HomeHeroMotion() {
  const background = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [reduced, setReduced] = useState(true);
  const [onScreen, setOnScreen] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
  const [hasFrame, setHasFrame] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(preference.matches);
    const updateVisibility = () => setPageVisible(!document.hidden);
    update();
    updateVisibility();
    preference.addEventListener("change", update);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      preference.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);

  useEffect(() => {
    const hero = background.current;
    const home = hero?.closest(".og-home");
    if (!hero || !home || !("IntersectionObserver" in window)) return;

    const visible = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.05 });
    visible.observe(hero);

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reveal = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.intersectionRatio < 0.16) continue;
        reveal.unobserve(entry.target);
        if (preference.matches && hero.dataset.enabled !== "true") continue;
        entry.target.setAttribute("data-home-revealed", "true");
      }
    }, { threshold: 0.16 });
    home.querySelectorAll("[data-home-reveal]").forEach((element) => reveal.observe(element));

    return () => { visible.disconnect(); reveal.disconnect(); };
  }, []);

  const playing = playChoice ?? !reduced;
  const running = playing && onScreen && pageVisible && !unavailable;

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (!running) {
      element.pause();
      return;
    }
    let cancelled = false;
    element.muted = true;
    element.play().catch(() => {
      if (!cancelled) setPlayChoice(false);
    });
    return () => { cancelled = true; };
  }, [running]);

  return <>
    <div className="og-home-hero-media" ref={background} data-enabled={playing} aria-hidden="true">
      <video ref={video} src="/assets/home/organic-green-30s.mp4" muted loop playsInline preload="none"
        data-ready={hasFrame && !unavailable} onPlaying={() => setHasFrame(true)}
        onError={() => setUnavailable(true)} />
    </div>
    {!unavailable && <button type="button" className="og-home-glass og-home-glass-on-photo og-home-motion-button og-home-hero-motion"
      data-show-label={reduced && !playing}
      aria-label={playing ? "Tạm dừng video quảng cáo" : "Phát video quảng cáo"}
      title={playing ? "Tạm dừng video quảng cáo" : "Phát video quảng cáo"}
      data-icon={playing ? "pause" : "play"} onClick={() => setPlayChoice(!playing)}>
      <span aria-hidden="true" />
      {reduced && !playing && <strong aria-hidden="true">Phát video</strong>}
    </button>}
  </>;
}
