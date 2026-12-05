"use client";

import { useEffect, useRef, useState } from "react";
import { animate } from "motion";

export function HomeHeroMotion({ videoUrl, poster }: { videoUrl: string; poster: string }) {
  const background = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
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
    if (!("IntersectionObserver" in window)) return;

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

    return () => { visible.disconnect(); reveal.disconnect(); };
  }, []);

  const running = !paused && onScreen && pageVisible && !unavailable;

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (!running) {
      element.pause();
      return;
    }
    element.defaultMuted = true;
    element.muted = true;
    void element.play().then(() => setHasFrame(true)).catch(() => {});
  }, [running]);

  return <>
    <div className="og-home-hero-media" ref={background} aria-hidden="true"
      style={{ backgroundImage: `url(${JSON.stringify(poster)})` }}>
      <video ref={video} src={videoUrl} autoPlay={running} muted loop playsInline preload={running ? "auto" : "none"}
        data-ready={hasFrame && !unavailable} onPlaying={() => setHasFrame(true)}
        onCanPlay={(event) => {
          if (running && event.currentTarget.paused) void event.currentTarget.play().catch(() => {});
        }}
        onError={() => setUnavailable(true)} />
    </div>
    {!unavailable && <button type="button" className="og-home-glass og-home-glass-on-photo og-home-motion-button og-home-hero-motion"
      aria-label={paused ? "Phát video" : "Tạm dừng video"}
      data-icon={paused ? "play" : "pause"} onClick={() => setPaused(!paused)}>
      <span aria-hidden="true" />
    </button>}
  </>;
}
