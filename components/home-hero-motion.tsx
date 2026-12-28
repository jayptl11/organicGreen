"use client";

import { useEffect, useRef, useState } from "react";
import { animate } from "motion";
import Image from "next/image";

function openingVideo(url: string) {
  if (url !== "/assets/home/organic-green-30s.mp4") return url;
  return window.matchMedia("(max-width: 700px)").matches ? "/assets/home/organic-green-30s-480p.mp4?v=1" : "/assets/home/organic-green-30s-720p.mp4?v=1";
}

export function HomeHeroMotion({ videoUrl, poster, active = true }: { videoUrl: string; poster: string; active?: boolean }) {
  const background = useRef<HTMLDivElement>(null);
  const posterImage = useRef<HTMLImageElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [posterReady, setPosterReady] = useState(false);
  const [source, setSource] = useState<string>();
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
    if (!("IntersectionObserver" in window)) { setOnScreen(true); return; }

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
    const revealed = new WeakSet<Element>();
    function watch(element: Element) {
      if (revealed.has(element)) return;
      revealed.add(element);
      reveal.observe(element);
    }
    home.querySelectorAll("[data-home-reveal]").forEach(watch);
    const productHash = "#chon-giai-phap";
    let waitingForProducts = false;
    function checkAnchor() {
      waitingForProducts = window.location.hash === productHash && !home?.querySelector(productHash);
    }
    checkAnchor();
    window.addEventListener("hashchange", checkAnchor);

    // Product and community sections can arrive after the above-the-fold content.
    const additions = new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) {
        if (!(node instanceof Element) || !home.contains(node)) continue;
        if (node.matches("[data-home-reveal]")) watch(node);
        node.querySelectorAll("[data-home-reveal]").forEach(watch);
      }
      if (waitingForProducts && window.location.hash === productHash) {
        const products = home.querySelector(productHash);
        if (products) { waitingForProducts = false; products.scrollIntoView(); }
      }
    });
    additions.observe(home, { childList: true, subtree: true });

    return () => {
      additions.disconnect();
      visible.disconnect();
      reveal.disconnect();
      window.removeEventListener("hashchange", checkAnchor);
    };
  }, []);

  useEffect(() => {
    if (posterImage.current?.complete) { setPosterReady(true); return; }
    const fallback = window.setTimeout(() => setPosterReady(true), 1200);
    return () => window.clearTimeout(fallback);
  }, []);

  const visible = onScreen && pageVisible && !unavailable;
  useEffect(() => {
    if (!visible || !posterReady || source || !videoUrl) return;
    const start = () => setSource(openingVideo(videoUrl));
    if (typeof window.requestIdleCallback === "function") {
      const job = window.requestIdleCallback(start, { timeout: 800 });
      return () => window.cancelIdleCallback(job);
    }
    const job = window.setTimeout(start, 180);
    return () => window.clearTimeout(job);
  }, [visible, posterReady, source, videoUrl]);

  const running = Boolean(source) && visible && active;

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

  return <div className="og-home-hero-media" ref={background} aria-hidden="true">
    <Image ref={posterImage} src={poster || "/assets/home/toan-canh.webp"} alt="" fill sizes="100vw" loading="eager" fetchPriority="low"
      unoptimized={!poster.startsWith("/assets/")} onLoad={() => setPosterReady(true)} onError={() => setPosterReady(true)} />
    <video ref={video} src={source} autoPlay={running} muted loop playsInline preload={running ? "auto" : "none"}
      data-ready={hasFrame && !unavailable} onPlaying={() => setHasFrame(true)}
      onCanPlay={(event) => {
        if (running && event.currentTarget.paused) void event.currentTarget.play().catch(() => {});
      }}
      onError={() => setUnavailable(true)} />
  </div>;
}
