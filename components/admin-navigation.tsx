"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useTransition,
  type ReactNode, type SetStateAction } from "react";
import { useRouter } from "next/navigation";

type AdminNavigation = {
  guards: Map<string, string | undefined>;
  drafts: Map<string, unknown>;
  allow: (nextPath?: string) => boolean;
};

const NavigationContext = createContext<AdminNavigation | null>(null);

export function AdminNavigationProvider({ children }: { children: ReactNode }) {
  const guards = useRef(new Map<string, string | undefined>()).current;
  const drafts = useRef(new Map<string, unknown>()).current;
  const allow = useCallback((nextPath?: string) =>
    !Array.from(guards.values()).some(path => !nextPath || path !== nextPath) ||
    window.confirm("Bạn có thay đổi chưa lưu. Rời trang và bỏ qua thay đổi?"), [guards]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
        !guards.size || !(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const next = new URL(link.href);
      if (next.origin !== location.origin || !next.pathname.startsWith("/quan-tri") ||
        (next.pathname === location.pathname && next.search === location.search)) return;
      if (!allow(next.pathname)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [allow, guards]);

  const context = useMemo(() => ({ guards, drafts, allow }), [guards, drafts, allow]);
  return <NavigationContext.Provider value={context}>{children}</NavigationContext.Provider>;
}

export function useAdminUnsavedChanges(dirty: boolean, preserveWithin?: string) {
  const guards = useContext(NavigationContext)?.guards;
  const id = useId();
  useEffect(() => {
    if (!dirty || !guards) return;
    guards.set(id, preserveWithin);
    const onUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", onUnload);
    return () => { guards.delete(id); window.removeEventListener("beforeunload", onUnload); };
  }, [dirty, guards, id, preserveWithin]);
}

export function useAdminDraft<T>(key: string) {
  const drafts = useContext(NavigationContext)?.drafts;
  const [value, setValue] = useState(() => drafts?.get(key) as T | undefined);
  const current = useRef(value);
  const update = useCallback((next: SetStateAction<T | undefined>) => {
    const updated = typeof next === "function" ? (next as (previous: T | undefined) => T | undefined)(current.current) : next;
    current.current = updated;
    if (updated === undefined) drafts?.delete(key);
    else drafts?.set(key, updated);
    setValue(updated);
  }, [drafts, key]);
  return [value, update] as const;
}

export function useAdminNavigationPermission() {
  return useContext(NavigationContext)?.allow;
}

export function AdminFilterForm({ action, className, children }: { action: string; className: string; children: ReactNode }) {
  const router = useRouter();
  const allow = useAdminNavigationPermission();
  const [pending, startTransition] = useTransition();
  return <form action={action} method="get" className={className} aria-busy={pending} onSubmit={event => {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value.trim()) params.append(name, value.trim());
    }
    const query = params.toString();
    const href = action + (query ? "?" + query : "");
    if (href === location.pathname + location.search || pending || allow?.(action) === false) return;
    startTransition(() => router.push(href, { scroll: false }));
  }}>
    {children}
    {pending && <span role="status" className="skip-visual">Đang lọc dữ liệu…</span>}
  </form>;
}
