"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Layers } from "lucide-react";

const easing = "cubic-bezier(.2,.8,.2,1)";
const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ExplodedGrid({ children }: { children: ReactNode }) {
  const grid = useRef<HTMLDivElement>(null);
  const animations = useRef<Animation[]>([]);
  function stop() {
    for (const animation of animations.current) animation.cancel();
    animations.current = [];
  }
  function play() {
    stop();
    if (!grid.current || reduceMotion()) return;
    const small = grid.current.clientWidth < 680;
    const settings = { duration: small ? 950 : 1480, easing: "linear" };
    const tilted = small ? "rotateX(23deg) rotateZ(-4deg) scale(.88)" : "rotateX(39deg) rotateZ(-8deg) scale(.85)";
    animations.current.push(
      grid.current.animate(
        [
          { transform: "rotateX(0deg) rotateZ(0deg) scale(1)", easing },
          { offset: 0.29, transform: tilted, easing },
          { offset: 0.54, transform: tilted, easing },
          { transform: "rotateX(0deg) rotateZ(0deg) scale(1)" },
        ],
        settings,
      ),
    );
    const cards = Array.from(grid.current.querySelectorAll<HTMLElement>(".ops-card"));
    const featured = cards.reduce((first, card) =>
      Number(card.dataset.count) > Number(first.dataset.count) ? card : first,
    );
    cards.forEach((card, i) => {
      const lift = (small ? 0.48 : 1) * [58, 106, 62, 42][i];
      const top = "translateZ(" + lift + "px)";
      animations.current.push(
        card.animate(
          [
            { transform: "translateZ(0)", offset: 0.06 + i * 0.035, easing },
            { transform: top, offset: 0.36 + i * 0.035, easing },
            { transform: top, offset: 0.54, easing },
            {
              transform:
                card === featured ? "translateZ(" + (small ? 60 : 108) + "px) scale(1.055)" : "translateZ(9px)",
              offset: 0.74,
              easing,
            },
            { transform: "translateZ(0)", offset: 1 },
          ],
          settings,
        ),
      );
      const face = card.querySelector(".ops-face")!;
      animations.current.push(
        face.animate(
          [
            { offset: 0, boxShadow: "0 5px 12px #1f554107" },
            { offset: 0.38, boxShadow: "0 35px 36px -8px #143d3540, inset 0 0 0 2px white" },
            { offset: 0.61, boxShadow: "0 38px 40px -9px #143d3545, inset 0 0 0 2px white" },
            { offset: 1, boxShadow: "0 5px 12px #1f554107" },
          ],
          settings,
        ),
      );
      card.querySelectorAll<HTMLElement>(".ops-icon, strong, .ops-label").forEach((part, index) => {
        const depth = (small ? 0.5 : 1) * [52, 34, 18][index];
        animations.current.push(
          part.animate(
            [
              { transform: "translateZ(0)", offset: 0.18, easing },
              { transform: "translateZ(" + depth + "px)", offset: 0.45, easing },
              { transform: "translateZ(" + depth + "px)", offset: 0.59, easing },
              { transform: "translateZ(0)" },
            ],
            settings,
          ),
        );
      });
    });
  }

  useLayoutEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    preference.addEventListener("change", stop);
    let played = false;
    try {
      played = !!sessionStorage.getItem("og-dashboard-intro");
    } catch {}
    const timer = window.setTimeout(() => {
      if (!played && !grid.current?.matches(":focus-within") && !preference.matches) {
        play();
        try {
          sessionStorage.setItem("og-dashboard-intro", "1");
        } catch {}
      }
    }, 140);
    return () => {
      clearTimeout(timer);
      preference.removeEventListener("change", stop);
      stop();
    };
  }, []);

  return (
    <>
      <button
        type="button"
        className="ops-replay"
        onClick={play}
        aria-label="Xem lại hiệu ứng tách lớp"
        title="Xem lại hiệu ứng tách lớp"
      >
        <Layers size={18} aria-hidden />
      </button>
      <div
        className="ops-stage"
        onFocus={stop}
        onPointerMove={(event) => {
          if (event.pointerType !== "mouse" || reduceMotion()) return;
          const card = (event.target as Element).closest<HTMLElement>(".ops-card");
          if (!card) return;
          const rect = card.getBoundingClientRect();
          const x = (event.clientX - rect.left) / rect.width;
          const y = (event.clientY - rect.top) / rect.height;
          card.style.setProperty("--turn", (x - 0.5) * 7 + "deg");
          card.style.setProperty("--tilt", (0.5 - y) * 7 + "deg");
          card.style.setProperty("--shine", x * 100 + "% " + y * 100 + "%");
        }}
      >
        <div className="ops-grid" ref={grid}>
          {children}
        </div>
      </div>
    </>
  );
}

// Animate the existing screen in place so navigation never remounts a dirty form.
export function AdminTransitions() {
  const path = usePathname();
  const tab = useSearchParams().get("muc");
  const key = path + (tab || "");
  const previous = useRef(key);
  const origin = useRef<{ path: string; rect: DOMRect } | null>(null);

  useLayoutEffect(() => {
    const main = document.querySelector<HTMLElement>(".admin-content");
    if (!main) return;
    function remember(event: MouseEvent) {
      if (
        !(event.target instanceof Element) ||
        event.button ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        reduceMotion()
      )
        return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      const button = event.target.closest<HTMLElement>("button, label");
      if (button && !button.closest("dialog")) {
        const r = button.getBoundingClientRect();
        main!.style.setProperty("--dialog-x", r.left + r.width / 2 + "px");
        main!.style.setProperty("--dialog-y", r.top + r.height / 2 + "px");
      }
      if (!link || link.target || link.origin !== location.origin || !link.pathname.startsWith("/quan-tri/")) return;
      if (
        link.pathname === location.pathname &&
        new URL(link.href).searchParams.get("muc") === new URLSearchParams(location.search).get("muc")
      )
        return;
      const source = link.closest<HTMLElement>("tr, article, .ops-card, .chat-kpis a") || link;
      origin.current = { path: link.pathname, rect: source.getBoundingClientRect() };
      source.animate(
        [
          { transform: "translateY(0)" },
          { transform: "translateY(-5px)", boxShadow: "0 14px 24px #214b3229" },
          { transform: "translateY(0)" },
        ],
        { duration: 240, easing },
      );
      main!.animate(
        [
          { opacity: 1, transform: "scale(1)" },
          { opacity: 0.7, transform: "scale(.986)" },
          { opacity: 1, transform: "scale(1)" },
        ],
        { duration: 280, easing },
      );
    }
    main.addEventListener("click", remember);
    return () => main.removeEventListener("click", remember);
  }, []);

  useLayoutEffect(() => {
    const navigate = previous.current !== key;
    previous.current = key;
    const source = origin.current?.path === path ? origin.current.rect : null;
    origin.current = null;
    const main = document.querySelector<HTMLElement>(".admin-content");
    if (!main) return;
    function show() {
      if (!main || main.querySelector(".admin-page-loading,.admin-skeleton")) return;
      observer.disconnect();
      const active = main.querySelector<HTMLElement>(".ops-chat-tabs [aria-current]");
      if (active && active.parentElement) {
        const tabs = active.parentElement;
        tabs.scrollLeft = active.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2;
      }
      if (!navigate || reduceMotion()) return;
      const bounds = main.getBoundingClientRect();
      const x = source ? source.left + source.width / 2 - bounds.left : bounds.width / 2;
      const y = source ? source.top + source.height / 2 - bounds.top : 70;
      const expand =
        source &&
        (/^\/quan-tri\/(san-pham|kiem-duyet|yeu-cau|bai-viet)\//.test(path) || /chatbox|lich-su-chat/.test(path));
      if (expand && source) {
        const top = Math.max(0, Math.min(bounds.height - 1, source.top - bounds.top));
        const bottom = Math.max(0, Math.min(bounds.height - top - 1, bounds.bottom - source.bottom));
        const left = Math.max(0, source.left - bounds.left);
        const right = Math.max(0, bounds.right - source.right);
        main.animate(
          [
            {
              clipPath: "inset(" + top + "px " + right + "px " + bottom + "px " + left + "px round 18px)",
              filter: bounds.height < 1600 ? "blur(3px)" : "none",
            },
            { clipPath: "inset(0 round 0px)", filter: "blur(0px)" },
          ],
          { duration: 300, easing },
        );
      }
      main.animate(
        [
          {
            opacity: 0.52,
            transformOrigin: x + "px " + y + "px",
            transform: expand ? "perspective(1200px) rotateX(6deg) scale(.82)" : "translateY(10px) scale(.985)",
          },
          { opacity: 1, transformOrigin: x + "px " + y + "px", transform: "none" },
        ],
        { duration: expand ? 330 : 220, easing },
      );
    }
    const observer = new MutationObserver(show);
    observer.observe(main, { childList: true, subtree: true });
    show();
    return () => observer.disconnect();
  }, [key, path]);
  return null;
}
