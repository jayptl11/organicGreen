"use client";

import { useEffect, useRef } from "react";
import type { FarmAnimal } from "./farm-animals";

export function FarmBanner({ animal, expanded }: { animal: FarmAnimal; expanded: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const open = useRef(expanded);

  useEffect(() => {
    open.current = expanded;
  }, [expanded]);

  useEffect(() => {
    const surface = canvas.current!;
    const button = surface.closest("button")!;
    const action = button.parentElement?.querySelector<HTMLButtonElement>(".pasture-interact");
    const narrow = matchMedia("(max-width: 780px)");
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    let scene: Awaited<ReturnType<typeof import("./farm-scene").createFarmScene>> = null;
    let loading = false;
    let disposed = false;
    let visible = false;
    let previous = 0;
    let frame = 0;
    let travel = 0;

    function render(now: number) {
      frame = 0;
      if (!scene || !visible || document.hidden || preference.matches) return;
      if (previous && now - previous < 15) {
        frame = requestAnimationFrame(render);
        return;
      }
      const dt = !previous ? 0 : Math.min(0.05, (now - previous) / 1000);
      previous = now;
      scene.draw(dt, travel, open.current);
      if (surface.dataset.ready !== "true") surface.dataset.ready = "true";
      frame = requestAnimationFrame(render);
    }

    function measure() {
      if (!visible || !scene || preference.matches) return;
      const bounds = surface.getBoundingClientRect();
      travel = (bounds.top + bounds.height / 2 - innerHeight / 2) / (innerHeight / 2 + bounds.height / 2);
      if (!frame && !document.hidden) frame = requestAnimationFrame(render);
    }

    function resize() {
      scene?.resize();
      measure();
    }

    async function start() {
      if (loading || scene || disposed || preference.matches) return;
      loading = true;
      try {
        const { createFarmScene } = await import("./farm-scene");
        if (disposed) return;
        const loaded = await createFarmScene(surface, animal);
        if (disposed || !loaded) {
          loaded?.dispose();
          return;
        }
        scene = loaded;
        resize();
      } catch {
        surface.dataset.ready = "false";
      } finally {
        loading = false;
      }
    }

    function point(event: MouseEvent) {
      const box = button.getBoundingClientRect();
      return {
        x: (event.clientX - box.left) / Math.max(1, box.width),
        y: (event.clientY - box.top) / Math.max(1, box.height),
      };
    }

    function onPointerMove(event: PointerEvent) {
      if (preference.matches || event.pointerType === "touch") return;
      const { x, y } = point(event);
      scene?.look(x, y);
    }

    function onPointerLeave() {
      scene?.leave();
    }

    function onClick(event: MouseEvent) {
      if (!scene || preference.matches) return;
      const defaultX = animal === "ga" && !narrow.matches ? 0.29 : animal === "ngan-vit" ? 0.56 : 0.66;
      const origin = { x: defaultX, y: animal === "ga" ? 0.82 : 0.73 };
      const hit = event.currentTarget === button && event.detail ? point(event) : origin;
      const inScene = animal === "ga" && !narrow.matches ? hit.x < 0.66 : hit.x > 0.38;
      const { x, y } = inScene ? hit : origin;
      scene.pulse(x, y);
      measure();
    }

    function onContextLost(event: Event) {
      event.preventDefault();
      surface.dataset.ready = "false";
      scene?.dispose();
      scene = null;
    }

    function onPreferenceChange() {
      if (preference.matches) {
        cancelAnimationFrame(frame);
        frame = 0;
        surface.dataset.ready = "false";
      } else if (visible) {
        previous = 0;
        void start();
        measure();
      }
    }

    const preload = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          preload.disconnect();
          void start();
        }
      },
      { rootMargin: "480px 0px" },
    );

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      previous = 0;
      if (visible) {
        void start();
        measure();
      } else if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    });

    const sizes = new ResizeObserver(resize);
    preload.observe(surface);
    observer.observe(surface);
    sizes.observe(surface);

    button.addEventListener("pointermove", onPointerMove);
    button.addEventListener("pointerleave", onPointerLeave);
    button.addEventListener("click", onClick);
    action?.addEventListener("click", onClick);
    surface.addEventListener("webglcontextlost", onContextLost);
    surface.addEventListener("webglcontextrestored", start);
    window.addEventListener("scroll", measure, { passive: true });
    document.addEventListener("visibilitychange", measure);
    preference.addEventListener("change", onPreferenceChange);

    return () => {
      disposed = true;
      preload.disconnect();
      observer.disconnect();
      sizes.disconnect();
      button.removeEventListener("pointermove", onPointerMove);
      button.removeEventListener("pointerleave", onPointerLeave);
      button.removeEventListener("click", onClick);
      action?.removeEventListener("click", onClick);
      surface.removeEventListener("webglcontextlost", onContextLost);
      surface.removeEventListener("webglcontextrestored", start);
      window.removeEventListener("scroll", measure);
      document.removeEventListener("visibilitychange", measure);
      preference.removeEventListener("change", onPreferenceChange);
      cancelAnimationFrame(frame);
      scene?.dispose();
    };
  }, [animal]);

  return <canvas ref={canvas} aria-hidden="true" />;
}
