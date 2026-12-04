"use client";

import { useEffect, useRef, useState } from "react";

export function HomeHeroMotion({ videoUrl, poster }: { videoUrl: string; poster: string }) {
  const background = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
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
    if (!hero || !home || !("IntersectionObserver" in window)) return;

    const visible = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.05 });
    visible.observe(hero);

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reveal = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.intersectionRatio < 0.16) continue;
        reveal.unobserve(entry.target);
        if (preference.matches && hero.dataset.userPlaying !== "true") continue;
        entry.target.setAttribute("data-home-revealed", "true");
      }
    }, { threshold: 0.16 });
    home.querySelectorAll("[data-home-reveal]").forEach((element) => reveal.observe(element));

    return () => { visible.disconnect(); reveal.disconnect(); };
  }, []);

  const playing = playChoice !== false;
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
    <div className="og-home-hero-media" ref={background} data-user-playing={playChoice === true} aria-hidden="true"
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
