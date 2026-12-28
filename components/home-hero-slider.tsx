"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { preload } from "react-dom";
import { ArrowDown, ArrowUpRight, Hand } from "lucide-react";
import { ConsultationLink } from "./consultation-dialog";
import { HomeHeroMotion } from "./home-hero-motion";
import { harvestRenderer } from "./harvest-scene";

const stops = [0, .54, 1];
const portrait = "(max-width: 760px) and (orientation: portrait)";
const mobileLandscape = "/assets/home/toan-canh-dien-thoai.webp";
const wideLandscape = "/assets/home/toan-canh.webp";
const ingredientPins = [
  { id: "wheat", label: "Lúa mì", tone: "wheat", align: "right", ax: 372, ay: 268, bx: 326, by: 134, lx: 294, ly: 134 },
  { id: "corn", label: "Ngô", tone: "corn", align: "left", ax: 602, ay: 248, bx: 676, by: 164, lx: 712, ly: 164 },
  { id: "soy", label: "Đậu tương", tone: "soy", align: "left", ax: 688, ay: 440, bx: 734, by: 386, lx: 756, ly: 386 },
] as const;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => value*value*(3-2*value);

export function HomeHeroSlider({ videoUrl, poster, button1, link1, button2, link2, editing, children, consultButton = "Tư vấn ngay", captions }: {
  videoUrl: string; poster: string; button1: string; link1: string; button2: string; link2: string;
  editing: boolean; children: ReactNode;
  consultButton?: string;
  captions: { name: string; title: string; accent: string; line: string }[];
}) {
  preload(mobileLandscape, { as: "image", media: portrait, fetchPriority: "high" });
  preload(wideLandscape, { as: "image", media: `not all and ${portrait}`, fetchPriority: "high" });
  const story = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [chapter, setChapter] = useState(0);
  const [interactive, setInteractive] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [scattering, setScattering] = useState(false);
  const motion = useRef({ burst: -Infinity, rotation: 0, drag: 0, start: 0, moved: false });
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const advance = useRef<number | undefined>(undefined);
  const scatterReset = useRef<number | undefined>(undefined);

  const stopTour = useCallback(() => {
    window.clearTimeout(advance.current);
    advance.current = undefined;
    story.current?.removeAttribute("data-touring");
  }, []);

  useEffect(() => () => {
    window.clearTimeout(scatterReset.current);
  }, []);

  useEffect(() => {
    // Hand control back on any new interaction, including a tap outside the scene.
    const events = ["pointerdown", "touchstart", "wheel", "keydown", "pagehide"];
    for (const event of events) window.addEventListener(event, stopTour, { passive: true, capture: true });
    document.addEventListener("visibilitychange", stopTour);
    return () => {
      stopTour();
      for (const event of events) window.removeEventListener(event, stopTour, true);
      document.removeEventListener("visibilitychange", stopTour);
    };
  }, [stopTour, editing, reduced]);

  useEffect(() => {
    const section = story.current!;
    const surface = canvas.current!;
    const art = surface.parentElement!;
    const stage = art.parentElement!;
    const input = motion.current;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const compact = matchMedia("(max-width: 760px)").matches;
    let renderer = harvestRenderer(surface, compact);
    let frame = 0, seconds = 0, previous = 0, angle = 0;
    let visible = false, current = -1;
    let resolution = Math.min(window.devicePixelRatio || 1, 1.25);
    let slowFrames = 0;
    let scroll = 0, target = 0, lastPhase = -1;

    function schedule() {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(render);
    }
    function measure() {
      const bounds = section.getBoundingClientRect();
      const length = bounds.height - stage.clientHeight;
      target = length > 0 ? clamp(-bounds.top / length) : 0;
      if (preference.matches || !visible) scroll = target;
      schedule();
    }
    function resize() {
      // Keep the full flight path, but allocate pixels only inside the clipped stage.
      const bleed = parseFloat(getComputedStyle(art).getPropertyValue("--canvas-bleed")) || 1;
      const frame = stage.getBoundingClientRect();
      const bounds = art.getBoundingClientRect();
      const fullWidth = bounds.width * bleed;
      const fullHeight = bounds.height * bleed;
      const marginX = (fullWidth - bounds.width) / 2;
      const marginY = (fullHeight - bounds.height) / 2;
      const left = Math.max(0, frame.left - bounds.left + marginX);
      const top = Math.max(0, frame.top - bounds.top + marginY);
      const right = Math.max(0, bounds.right + marginX - frame.right);
      const bottom = Math.max(0, bounds.bottom + marginY - frame.bottom);
      const width = fullWidth - left - right;
      const height = fullHeight - top - bottom;
      if (width <= 0 || height <= 0) return;
      const scale = Math.min(resolution, Math.sqrt(1_600_000 / (width * height)));
      surface.style.left = `${left - marginX}px`;
      surface.style.top = `${top - marginY}px`;
      surface.style.width = `${width}px`;
      surface.style.height = `${height}px`;
      const pixelsX = Math.round(width * scale);
      const pixelsY = Math.round(height * scale);
      if (surface.width !== pixelsX) surface.width = pixelsX;
      if (surface.height !== pixelsY) surface.height = pixelsY;
      renderer?.resize(-left * scale, -bottom * scale, fullWidth * scale, fullHeight * scale, bleed);
      measure();
    }
    function onScroll() {
      if (visible) measure();
    }
    function render(now: number) {
      frame = 0;
      if (!visible || document.hidden) return;
      const dt = previous ? Math.min(.1, (now - previous)/1000) : 0;
      previous = now;
      const still = preference.matches;
      if (!still) seconds += dt;
      scroll += (target-scroll)*(still ? 1 : 1 - Math.exp(-dt*16));
      if (Math.abs(target-scroll) < .0005) scroll = target;
      const step = scroll < .29 ? 0 : scroll < .77 ? 1 : 2;
      if (step !== current) {
        current = step;
        setChapter(step);
      }
      const phase = still ? stops[step] : scroll;
      const video = ease(clamp((phase-.64)/.32));
      const packing = ease(clamp((phase-.32)/.18));
      if (phase !== lastPhase) {
        section.style.setProperty("--flight", String(phase));
        section.style.setProperty("--packing", String(packing));
        section.style.setProperty("--portal", String(video));
        section.style.setProperty("--dusk", String(ease(clamp((phase-.21)/.16))));
        lastPhase = phase;
      }
      if (renderer && phase < .96) {
        const elapsed = (now - input.burst)/1000;
        const scatter = still ? 0 : ease(clamp(elapsed/.62)) * (1-ease(clamp((elapsed-1.22)/1.08)));
        angle += (input.rotation-angle)*(1-Math.exp(-dt*12));
        renderer.draw(seconds, angle + seconds*.3 + phase*3.4, scatter, phase);
        // Only reduce render resolution after sustained slow frames, never for a solitary hitch.
        if (!still && dt > .024 && resolution > .76) {
          if (++slowFrames >= 18) {
            slowFrames = 0;
            resolution = Math.max(.75,resolution*.76);
            resize();
          }
        } else slowFrames = Math.max(0,slowFrames-1);
      }
      if (!still && ((renderer && phase < .96) || scroll !== target)) schedule();
    }
    function syncPreference() {
      setReduced(preference.matches);
      setInteractive(Boolean(renderer) && !preference.matches);
      measure();
    }
    function lost(event: Event) {
      event.preventDefault();
      renderer = null;
      setInteractive(false);
      section.dataset.rendered = "false";
    }
    function restored() {
      renderer = harvestRenderer(surface, compact);
      section.dataset.rendered = String(Boolean(renderer));
      resize();
      syncPreference();
    }
    section.dataset.rendered = String(Boolean(renderer));
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) stopTour();
      section.toggleAttribute("data-past-hero", entry.intersectionRatio < .25 && entry.boundingClientRect.top < 0);
      previous = 0;
      measure();
    }, { threshold: [0, .25] });
    visibility.observe(stage);
    const size = new ResizeObserver(resize);
    size.observe(stage);
    size.observe(art);
    resize();
    syncPreference();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", measure);
    preference.addEventListener("change", syncPreference);
    surface.addEventListener("webglcontextlost", lost);
    surface.addEventListener("webglcontextrestored", restored);
    return () => {
      visibility.disconnect();
      size.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", measure);
      preference.removeEventListener("change", syncPreference);
      surface.removeEventListener("webglcontextlost", lost);
      surface.removeEventListener("webglcontextrestored", restored);
      cancelAnimationFrame(frame);
      renderer?.dispose();
    };
  }, [stopTour]);

  function go(index: number) {
    const section = story.current!;
    const distance = section.offsetHeight - section.firstElementChild!.clientHeight;
    const start = section.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: index === 0 ? 0 : start + distance * stops[index], behavior: reduced ? "instant" : "smooth" });
  }

  function separateGrains() {
    stopTour();
    motion.current.burst = performance.now();
    motion.current.rotation += Math.PI*.75;
    setScattering(true);
    window.clearTimeout(scatterReset.current);
    scatterReset.current = window.setTimeout(() => setScattering(false), 2350);
    if (editing) return;
    advance.current = window.setTimeout(() => {
      go(1);
      story.current?.setAttribute("data-touring", "");
      advance.current = window.setTimeout(() => {
        stopTour();
        go(2);
      }, 5000);
    }, 900);
  }

  const current = captions[chapter];
  return <section ref={story} className="harvest" data-step={chapter} aria-labelledby="home-hero-title">
    <div className="harvest-stage"
      onTouchStart={event => {
        swiped.current = false;
        const touch = event.touches[0];
        swipe.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchCancel={() => { swipe.current = null; }}
      onTouchEnd={event => {
        const start = swipe.current;
        swipe.current = null;
        if (!start || event.touches.length) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        swiped.current = true;
        const next = chapter + (dx < 0 ? 1 : -1);
        if (next >= 0 && next < captions.length) go(next);
      }}
      onClickCapture={event => {
        if (swiped.current && event.detail > 0) {
          swiped.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}>
      <picture className="harvest-land" aria-hidden="true">
        <source media={portrait} srcSet={mobileLandscape} />
        <img src={wideLandscape} alt="" fetchPriority="high" />
      </picture>
      <div className="harvest-night" aria-hidden="true" />
      <div className="harvest-film" aria-hidden={chapter !== 2}>
        <HomeHeroMotion key={videoUrl} videoUrl={videoUrl} poster={poster} active={chapter === 2 || editing} />
      </div>
      <div className="harvest-art">
        <div className="harvest-halo" />
        <canvas ref={canvas} aria-hidden="true" />
        <div className="harvest-pins" data-hidden={chapter !== 0 || scattering || undefined} aria-hidden="true">
          <svg className="harvest-pins-svg" viewBox="0 0 1000 862" preserveAspectRatio="none">
            {ingredientPins.map((pin) => (
              <g key={pin.id} className={`harvest-pin-svg is-${pin.tone}`}>
                <polyline points={`${pin.ax},${pin.ay} ${pin.bx},${pin.by} ${pin.lx},${pin.ly}`} />
                <circle className="harvest-pin-ring" cx={pin.ax} cy={pin.ay} r="13" />
                <circle className="harvest-pin-halo" cx={pin.ax} cy={pin.ay} r="9" />
                <circle className="harvest-pin-core" cx={pin.ax} cy={pin.ay} r="4.5" />
              </g>
            ))}
          </svg>
          {ingredientPins.map((pin) => (
            <span
              key={pin.id}
              className={`harvest-pin-tag is-${pin.tone} is-align-${pin.align}`}
              style={{ left: `${pin.lx / 10}%`, top: `${(pin.ly / 862) * 100}%` }}
            >
              <span className="harvest-pin-dot" />
              {pin.label}
            </span>
          ))}
        </div>
        <div className="harvest-pack" inert={chapter !== 1}>{children}</div>
        {interactive && chapter === 0 && <button type="button" className="harvest-touch"
          aria-label="Chạm để tách hạt và xem lần lượt sản phẩm, video trang trại"
          onPointerDown={event => {
            event.currentTarget.setPointerCapture(event.pointerId);
            const input = motion.current;
            input.start = event.clientX;
            input.drag = input.rotation;
            input.moved = false;
          }}
          onPointerMove={event => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            const input = motion.current;
            const distance = event.clientX - input.start;
            if (Math.abs(distance) > 5) input.moved = true;
            input.rotation = input.drag + distance*.016;
          }}
          onClick={event => {
            const input = motion.current;
            if (!input.moved || event.detail === 0) separateGrains();
          }}>
          <span><Hand size={16} /> Chạm để tách hạt</span>
        </button>}
      </div>
      <div className="harvest-copy">
        <p className="harvest-kicker">
          <img
            className="harvest-kicker-logo"
            src="/assets/home/nt-vina-outro.webp"
            alt=""
            width={280}
            height={170}
          />
          <span>Nam Thành</span>
        </p>
        <h1 id="home-hero-title" key={chapter}>{current.title} <em>{current.accent}</em>
          <small>{current.line}</small>
        </h1>
        <div className="harvest-actions">
          <a className="button harvest-find" href={link1 || "#chon-giai-phap"}>{button1 || "Tìm sản phẩm"} <ArrowUpRight size={19} /></a>
          <ConsultationLink className="button harvest-consult">{consultButton}</ConsultationLink>
        </div>
        {link2 && button2 && <a className="harvest-about" href={link2}>{button2} <ArrowDown size={15} /></a>}
      </div>
      <nav className="harvest-steps" aria-label="Hành trình Nam Thành">
        {captions.map(({ name }, index) => <button type="button" key={index} aria-current={chapter === index ? "step" : undefined}
          aria-label={name} onClick={() => go(index)}><span />{name}</button>)}
      </nav>
    </div>
  </section>;
}
