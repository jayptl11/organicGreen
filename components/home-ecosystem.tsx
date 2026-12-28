"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Factory,
  FlaskConical,
  Hand,
  Pause,
  Play,
  RotateCcw,
  Store,
  Tractor,
  Warehouse,
  X,
} from "lucide-react";
import { resolveEcosystemModel, type EcosystemNodeId } from "@/lib/home-ecosystem";
import type { createEcosystemScene } from "./ecosystem-scene";

const icons = { feed: Factory, farm: Tractor, food: Warehouse, mart: Store, bio: FlaskConical };
type Scene = ReturnType<typeof createEcosystemScene>;
type Props = { members: string[]; opening?: string; formation?: string; chain?: string };

export function HomeEcosystemSection(props: Props) {
  const model = resolveEcosystemModel(props);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  const [selected, setSelected] = useState<EcosystemNodeId>("hub");
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const selection = useRef(selected);
  const detailId = useId();
  const active = model.units.find((unit) => unit.id === selected);
  const gesture = useRef({ id: -1, start: 0, y: 0, last: 0, moved: false });
  const running = ready && visible && !paused;

  function choose(id: EcosystemNodeId) {
    const next = id === selection.current ? "hub" : id;
    selection.current = next;
    setSelected(next);
    scene.current?.select(next);
    setPaused(false);
  }

  useEffect(() => {
    const stage = stageRef.current!;
    const canvas = canvasRef.current!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let inView = false,
      near = false,
      loading = false,
      removed = false,
      failed = false;
    const sync = () => setVisible(inView && !document.hidden);
    function fallback() {
      setReady(false);
      scene.current?.dispose();
      scene.current = null;
    }
    async function load() {
      if (motion.matches) return fallback();
      if (!near || loading || failed || scene.current) return;
      loading = true;
      try {
        const { createEcosystemScene } = await import("./ecosystem-scene");
        if (removed || motion.matches || !near) return;
        const world = createEcosystemScene(canvas, stage.clientWidth < 650);
        scene.current = world;
        world.resize();
        if (selection.current !== "hub") world.select(selection.current);
        world.draw(0);
        setReady(true);
      } catch {
        failed = true;
        fallback();
      } finally {
        loading = false;
      }
    }
    function onLost(event: Event) {
      event.preventDefault();
      fallback();
    }
    const resize = new ResizeObserver(() => {
      scene.current?.resize();
      if (inView) scene.current?.draw(0);
    });
    const preload = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        if (near) void load();
      },
      { rootMargin: "450px 0px" },
    );
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    preload.observe(stage);
    visibility.observe(stage);
    resize.observe(stage);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", load);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", load);
    return () => {
      removed = true;
      preload.disconnect();
      resize.disconnect();
      visibility.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", load);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", load);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    let frame = 0,
      previous = 0,
      nextFrame = 0,
      slow = 0;
    function tick(now: number) {
      const world = scene.current;
      if (!world) return;
      const elapsed = previous ? now - previous : 0;
      if (now >= nextFrame - 1) {
        nextFrame = Math.max(nextFrame + 1000 / 60, now + 8);
        world.draw(Math.min(0.08, elapsed / 1000));
        previous = now;
        slow = elapsed > 25 ? slow + 1 : Math.max(0, slow - 1);
        if (slow >= 9) {
          slow = 0;
          world.lowerResolution();
        }
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running]);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = model.units.length;
    const next = {
      ArrowRight: (index + 1) % count,
      ArrowLeft: (index + count - 1) % count,
      ArrowDown: (index + 1) % count,
      ArrowUp: (index + count - 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
    if (selection.current !== model.units[next].id) choose(model.units[next].id);
  }

  return (
    <section
      className="og-df-ecosystem"
      id="cac-don-vi-thanh-vien"
      aria-labelledby="home-ecosystem-title"
      data-selected={selected}
      data-running={running}
      data-ready={ready}
      onKeyDown={(e) => {
        if (e.key === "Escape" && active) choose("hub");
      }}
    >
      <div className="eco-layout">
        <div className="eco-heading">
          <h2 id="home-ecosystem-title">
            Các đơn vị <em>thành viên</em>
          </h2>
          <Link href="/gioi-thieu">
            {model.hub.fullName} <ArrowUpRight size={17} aria-hidden />
          </Link>
        </div>
        <div className="eco-visual">
          <div className="eco-stage" ref={stageRef}>
            <picture>
              <source
                media="(max-width: 767px)"
                srcSet="/assets/home/sa-ban-don-vi-thanh-vien-dien-thoai.webp"
                width={768}
                height={432}
              />
              <img
                src="/assets/home/sa-ban-don-vi-thanh-vien.webp"
                alt="Sa bàn các đơn vị thành viên Organic Green"
                width={1344}
                height={756}
                loading="lazy"
                decoding="async"
              />
            </picture>
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                gesture.current = {
                  id: event.pointerId,
                  start: event.clientX,
                  last: event.clientX,
                  y: event.clientY,
                  moved: false,
                };
              }}
              onPointerMove={(event) => {
                const g = gesture.current;
                if (g.id !== event.pointerId) return;
                if (Math.abs(event.clientX - g.start) > 6) g.moved = true;
                if (!g.moved) return;
                scene.current?.drag(event.clientX - g.last);
                g.last = event.clientX;
                if (paused) scene.current?.draw(0);
              }}
              onLostPointerCapture={() => {
                gesture.current.id = -1;
                scene.current?.release();
              }}
              onPointerUp={(event) => {
                const g = gesture.current;
                if (g.id !== event.pointerId || g.moved || Math.abs(event.clientY - g.y) > 7) return;
                const rect = event.currentTarget.getBoundingClientRect();
                const hit = scene.current?.pick(
                  (event.clientX - rect.left) / rect.width,
                  (event.clientY - rect.top) / rect.height,
                );
                if (hit) choose(hit);
              }}
            />
          </div>
          {ready && (
            <div className="eco-tools">
              <button
                type="button"
                aria-label="Dựng lại sa bàn"
                title="Dựng lại sa bàn"
                onClick={() => {
                  choose("hub");
                  scene.current?.replay();
                }}
              >
                <RotateCcw size={17} />
              </button>
              <button
                type="button"
                aria-label={paused ? "Tiếp tục chuyển động" : "Tạm dừng chuyển động"}
                onClick={() => setPaused(!paused)}
              >
                {paused ? <Play size={17} /> : <Pause size={17} />}
              </button>
            </div>
          )}
          {ready && (
            <div className="eco-hint">
              {active ? (
                <button type="button" onClick={() => choose("hub")}>
                  <X size={17} /> Xem toàn chuỗi
                </button>
              ) : (
                <span>
                  <Hand size={17} /> Kéo để xoay · Chạm để tách đảo
                </span>
              )}
            </div>
          )}
        </div>
        <div className="eco-selector">
          <div className="eco-units" role="group" aria-label="Chọn đơn vị thành viên">
            {model.units.map((unit, i) => {
              const Icon = icons[unit.id];
              return (
                <button
                  type="button"
                  key={unit.id}
                  aria-pressed={unit.id === selected}
                  aria-controls={detailId}
                  onClick={() => choose(unit.id)}
                  onKeyDown={(e) => navigate(e, i)}
                >
                  <Icon aria-hidden size={21} strokeWidth={1.7} />
                  <span>{unit.shortLabel}</span>
                  <ChevronRight size={18} aria-hidden />
                </button>
              );
            })}
          </div>
          <div id={detailId} className="eco-detail" aria-live="polite">
            {active ? (
              <>
                <strong>{active.fullName || active.shortLabel}</strong>
                {!ready && (
                  <button type="button" onClick={() => choose("hub")}>
                    Xem toàn chuỗi
                  </button>
                )}
              </>
            ) : (
              <p>{model.hub.lead?.replace(/:$/, ".") || model.hub.description}</p>
            )}
          </div>
          {model.extraMembers.length > 0 && (
            <div className="eco-extra">
              Đơn vị khác trong danh sách:
              <ul>
                {model.extraMembers.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
