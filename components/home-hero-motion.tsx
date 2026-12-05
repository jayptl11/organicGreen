"use client";

import { useEffect, useRef, useState } from "react";
import { animate } from "motion";

export function HomeHeroMotion({ videoUrl, poster }: { videoUrl: string; poster: string }) {
  const background = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [onScreen, setOnScreen] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const updateVisibility = () => setPageVisible(!document.hidden);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => {
    const hero = background.current;
    const home = hero?.closest(".og-home");
    if (!hero || !home) return;

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReduceMotion(preference.matches);
    updatePreference();
    preference.addEventListener("change", updatePreference);
    if (!("IntersectionObserver" in window)) return () => preference.removeEventListener("change", updatePreference);

    const visible = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.05 });
    visible.observe(hero);

    const reveal = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.intersectionRatio < 0.16) continue;
        reveal.unobserve(entry.target);
        if (preference.matches) continue;
        const kind = entry.target.getAttribute("data-home-reveal");
        const start = kind === "pack" ? "perspective(1000px) rotateY(-8deg) translateY(10px)" :
          kind === "photo" ? "translateY(18px)" : "translateY(12px)";
        const end = kind === "pack" ? "perspective(1000px) rotateY(0deg) translateY(0px)" : "translateY(0px)";
        animate(entry.target, { opacity: [0.82, 1], transform: [start, end] },
          { duration: kind === "pack" ? 0.75 : 0.55, ease: [0.22, 0.68, 0.25, 1] });
      }
    }, { threshold: 0.16 });
    home.querySelectorAll("[data-home-reveal]").forEach((element) => reveal.observe(element));

    return () => { visible.disconnect(); reveal.disconnect(); preference.removeEventListener("change", updatePreference); };
  }, []);

  const playing = playChoice ?? !reduceMotion;
  const running = playing && onScreen && pageVisible && !unavailable;

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (!running || (playChoice === null && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      element.pause();
      return;
    }
    let cancelled = false;
    element.muted = true;
    element.play().catch(() => {
      if (!cancelled) setPlayChoice(false);
    });
    return () => { cancelled = true; };
  }, [playChoice, running]);

  return <>
    <div className="og-home-hero-media" ref={background} aria-hidden="true"
      style={{ backgroundImage: `url(${JSON.stringify(poster)})` }}>
      <video ref={video} src={videoUrl} muted loop playsInline preload="none"
        data-ready={hasFrame && !unavailable} onPlaying={() => setHasFrame(true)}
        onError={() => setUnavailable(true)} />
    </div>
    {!unavailable && <button type="button" className="og-home-glass og-home-glass-on-photo og-home-motion-button og-home-hero-motion"
      data-show-label={!playing}
      aria-label={playing ? "Tạm dừng video quảng cáo" : "Phát video quảng cáo"}
      title={playing ? "Tạm dừng video quảng cáo" : "Phát video quảng cáo"}
      data-icon={playing ? "pause" : "play"} onClick={() => setPlayChoice(!playing)}>
      <span aria-hidden="true" />
      {!playing && <strong aria-hidden="true">Phát video</strong>}
    </button>}
  </>;
}
