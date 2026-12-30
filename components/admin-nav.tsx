"use client";

import { motion, useReducedMotion } from "motion/react";
import { AdminTransitions } from "./admin-motion";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  FileText,
  Globe,
  History,
  KeyRound,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageSquareText,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  ShieldCheck,
  SlidersHorizontal,
  Leaf,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AdminDashboardCounts } from "@/lib/admin-dashboard";
import { useAdminNavigationPermission } from "./admin-navigation";

type AdminNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  badgeKey?: "leads" | "moderation" | "partners" | "chat" | "aiPosts";
  badgeTone?: "alert" | "muted";
};

type AdminNavGroup = {
  heading: string;
  items: readonly AdminNavItem[];
};

const navGroups: readonly AdminNavGroup[] = [
  {
    heading: "Vận hành hàng ngày",
    items: [
      { href: "/quan-tri", label: "Tổng quan", icon: LayoutDashboard, exact: true },
      { href: "/quan-tri/yeu-cau", label: "Yêu cầu tư vấn", icon: MessageSquareText, badgeKey: "leads", badgeTone: "alert" },
      { href: "/quan-tri/kiem-duyet", label: "Kiểm duyệt", icon: ShieldCheck, badgeKey: "moderation", badgeTone: "alert" },
      { href: "/quan-tri/doi-tac", label: "Thành viên", icon: Users, badgeKey: "partners", badgeTone: "alert" },
    ],
  },
  {
    heading: "Nội dung & Sản phẩm",
    items: [
      { href: "/quan-tri/san-pham", label: "Sản phẩm", icon: Package },
      { href: "/quan-tri/bai-viet", label: "Bài viết website", icon: FileText },
      { href: "/quan-tri/noi-dung", label: "Nội dung website", icon: LayoutTemplate },
      { href: "/quan-tri/hieu-ung", label: "Hiệu ứng theo mùa", icon: Leaf },
    ],
  },
  {
    heading: "Trợ lý AI",
    items: [
      { href: "/quan-tri/chatbox", label: "Quản lý Chatbox", icon: History, badgeKey: "chat", badgeTone: "muted" },
      { href: "/quan-tri/bai-viet-ai", label: "Bài AI Cộng đồng", icon: PenTool, badgeKey: "aiPosts", badgeTone: "alert" },
      { href: "/quan-tri/ai", label: "Cấu hình AI", icon: SlidersHorizontal },
    ],
  },
];

const allNavItems = navGroups.flatMap((group) => group.items);
const collapseStorageKey = "og_admin_sidebar_collapsed";
const badgeRefreshMs = 60_000;

function useAdminCounts() {
  const [counts, setCounts] = useState<AdminDashboardCounts>();

  useEffect(() => {
    const controller = new AbortController();
    let lastRequest = -Infinity;
    let requesting = false;
    let signedOut = false;
    async function refresh() {
      const now = Date.now();
      if (document.hidden || requesting || signedOut || now - lastRequest < badgeRefreshMs) return;
      lastRequest = now;
      requesting = true;
      try {
        const response = await fetch("/api/admin/counts", { signal: controller.signal, cache: "no-store" });
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          signedOut = true;
          setCounts(undefined);
        } else if (response.ok) {
          const nextCounts = await response.json() as AdminDashboardCounts;
          if (!controller.signal.aborted) setCounts(nextCounts);
        }
      } catch {
        // Keep the previous counts if a background refresh fails.
      } finally {
        requesting = false;
      }
    }
    const firstRefresh = window.setTimeout(refresh, 0);
    const timer = window.setInterval(refresh, badgeRefreshMs);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearTimeout(firstRefresh);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return counts;
}

function badgeValue(counts: AdminDashboardCounts | undefined, key?: AdminNavItem["badgeKey"]) {
  if (!counts || !key) return 0;
  switch (key) {
    case "leads": return counts.newLeads;
    case "moderation": return counts.pendingPosts + counts.pendingComments;
    case "partners": return counts.pendingApplications;
    case "chat": return counts.unansweredQuestions;
    case "aiPosts": return counts.failedAIRuns;
  }
}

function AdminNavItemContent({
  icon: Icon, label, badge = 0, tone = "alert",
}: {
  icon: LucideIcon; label: string; badge?: number; tone?: "alert" | "muted";
}) {
  const { pending } = useLinkStatus();
  return <>
    <span className="admin-sidebar-icon" aria-hidden="true">
      <Icon size={18} strokeWidth={1.9} />
    </span>
    <span className="admin-sidebar-label" data-pending={pending}>
      {label}
    </span>
    {badge > 0 && (
      <span className={"admin-sidebar-count" + (tone === "muted" ? " is-muted" : "")} aria-label={`${badge} mục cần chú ý`}>
        {badge > 99 ? "99+" : badge}
      </span>
    )}
  </>;
}

function initialFor(email: string) {
  const trimmed = email.trim();
  return trimmed ? trimmed[0].toUpperCase() : "Q";
}

function isRouteActive(path: string, item: AdminNavItem) {
  if (item.href === "/quan-tri/chatbox" && path === "/quan-tri/lich-su-chat") return true;
  if (item.exact) return path === item.href;
  return path === item.href || path.startsWith(item.href + "/");
}

export function AdminShell({
  email,
  demo,
  logoutAction,
  children,
}: {
  email: string;
  demo?: boolean;
  logoutAction: () => void | Promise<void>;
  children: ReactNode;
}) {
  const path = usePathname();
  const reduced = useReducedMotion();
  const allowNavigation = useAdminNavigationPermission();
  const counts = useAdminCounts();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreBelow, setMoreBelow] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const closeDrawerRef = useRef<HTMLButtonElement>(null);
  const wasMobileOpen = useRef(false);

  const activeItem = allNavItems.find((item) => isRouteActive(path, item));
  const mobileTitle = path === "/quan-tri/tai-khoan" ? "Tài khoản quản trị" : (activeItem?.label ?? "Tổng quan");

  useEffect(() => {
    try {
      if (window.localStorage.getItem(collapseStorageKey) === "1") setCollapsed(true);
    } catch {}
  }, []);

  function toggleCollapsed() {
    setCollapsed((value) => {
      const next = !value;
      try { window.localStorage.setItem(collapseStorageKey, next ? "1" : "0"); } catch {}
      return next;
    });
  }

  useEffect(() => {
    setMobileOpen(false);
  }, [path]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => setMoreBelow(nav.scrollHeight - nav.scrollTop - nav.clientHeight > 4);
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    for (const group of nav.children) observer.observe(group);
    nav.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => { observer.disconnect(); nav.removeEventListener("scroll", measure); };
  }, []);

  useEffect(() => {
    const nav = navRef.current;
    const current = nav?.querySelector('[aria-current="page"]');
    if (!nav || !current) return;
    const frame = nav.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.top < frame.top) nav.scrollTop += item.top - frame.top - 8;
    else if (item.bottom > frame.bottom) nav.scrollTop += item.bottom - frame.bottom + 24;
  }, [path, mobileOpen]);

  useEffect(() => {
    if (!mobileOpen) {
      if (wasMobileOpen.current) menuToggleRef.current?.focus({ preventScroll: true });
      wasMobileOpen.current = false;
      return;
    }
    wasMobileOpen.current = true;
    closeDrawerRef.current?.focus({ preventScroll: true });

    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
        return;
      }
      const sidebar = sidebarRef.current;
      if (event.key !== "Tab" || !sidebar) return;
      const controls = [...sidebar.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)")]
        .filter(control => control.tabIndex >= 0 && control.getClientRects().length);
      const first = controls[0];
      const last = controls.at(-1);
      if (!first || !last) return;
      const active = document.activeElement;
      if (!sidebar.contains(active) || active === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }

    const desktopMedia = window.matchMedia("(min-width: 961px)");
    function onMediaChange(event: MediaQueryListEvent) {
      if (event.matches) setMobileOpen(false);
    }

    document.addEventListener("keydown", onKeyDown);
    desktopMedia.addEventListener("change", onMediaChange);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      desktopMedia.removeEventListener("change", onMediaChange);
    };
  }, [mobileOpen]);

  return <div className="admin-shell admin" data-collapsed={collapsed ? "true" : undefined} data-mobile-open={mobileOpen ? "true" : undefined}>
    {mobileOpen && <div className="admin-sidebar-backdrop" aria-hidden="true" onClick={() => setMobileOpen(false)} />}

    <aside ref={sidebarRef} id="admin-sidebar" className="admin-sidebar" aria-label="Thanh bên quản trị"
      role={mobileOpen ? "dialog" : undefined} aria-modal={mobileOpen || undefined}>
      <div className="admin-sidebar-top">
        <Link href="/quan-tri" className="admin-sidebar-brand" title="Tổng quan quản trị Organic Green" onClick={() => setMobileOpen(false)}>
          <span className="admin-sidebar-logo">
            <img src="/assets/home/nt-vina-outro.webp" alt="" width={55} height={34} />
          </span>
          <span className="ops-brand-name">Nam Thành<small>Quản trị</small></span>
        </Link>

        <button
          type="button"
          className="admin-sidebar-collapse"
          aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
          title={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
          aria-pressed={collapsed}
          onClick={toggleCollapsed}
        >
          {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
        </button>

        <button
          ref={closeDrawerRef}
          type="button"
          className="admin-sidebar-close"
          aria-label="Đóng menu quản trị"
          onClick={() => setMobileOpen(false)}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="admin-sidebar-nav-area">
      <nav ref={navRef} className="admin-sidebar-nav" aria-label="Điều hướng quản trị">
        {navGroups.map((group) => <div key={group.heading} className="admin-sidebar-group">
          <p className="admin-sidebar-group-title">{group.heading}</p>
          <ul className="admin-sidebar-list">
            {group.items.map((item) => {
              const current = isRouteActive(path, item);
              const badge = badgeValue(counts, item.badgeKey);
              return <li key={item.href}>
                <Link
                  href={item.href}
                  className="admin-nav-link admin-sidebar-link"
                  aria-current={current ? "page" : undefined}
                  title={collapsed ? (badge > 0 ? `${item.label} (${badge})` : item.label) : undefined}
                  onClick={() => setMobileOpen(false)}
                >
                  {current && <motion.span aria-hidden="true" layoutId="admin-selection" className="ops-glass" transition={reduced ? {duration:0} : {type:"spring",stiffness:470,damping:38}} />}
                  <AdminNavItemContent icon={item.icon} label={item.label} badge={badge} tone={item.badgeTone} />
                </Link>
              </li>;
            })}
          </ul>
        </div>)}
      </nav>
      {moreBelow && <button type="button" className="admin-sidebar-scroll-more" title="Xem thêm mục quản trị" aria-label="Xem thêm mục quản trị"
        onClick={() => navRef.current?.scrollBy({ top: Math.max(120, (navRef.current?.clientHeight ?? 0) - 48) })}>
        <ChevronDown size={16} aria-hidden="true" /><span>Xem thêm mục</span>
      </button>}
      </div>

      <div className="admin-sidebar-footer">
        <div className="admin-sidebar-account" title={email}>
          <span className="admin-sidebar-avatar" aria-hidden="true">{initialFor(email)}</span>
          <div className="admin-sidebar-account-copy">
            <strong>Quản trị viên</strong>
            <span className="admin-sidebar-email">{email}</span>
          </div>
        </div>

        <div className="admin-sidebar-actions">
          <Link href="/quan-tri/tai-khoan" className="admin-sidebar-action" aria-current={path === "/quan-tri/tai-khoan" ? "page" : undefined}
            title="Đổi mật khẩu" onClick={() => setMobileOpen(false)}>
            <AdminNavItemContent icon={KeyRound} label="Đổi mật khẩu" />
          </Link>
          <Link href="/" target="_blank" rel="noopener noreferrer" className="admin-sidebar-action" title="Xem website (mở tab mới)">
            <span className="admin-sidebar-icon" aria-hidden="true"><Globe size={17} strokeWidth={1.9} /></span>
            <span className="admin-sidebar-label">Xem website ↗</span>
          </Link>
          <form action={logoutAction} className="admin-sidebar-logout-form"
            onSubmit={event => { if (allowNavigation?.() === false || !window.confirm("Đăng xuất khỏi trang quản trị?")) event.preventDefault(); }}>
            <button type="submit" className="admin-sidebar-action admin-sidebar-logout" title="Đăng xuất">
              <span className="admin-sidebar-icon" aria-hidden="true"><LogOut size={17} strokeWidth={1.9} /></span>
              <span className="admin-sidebar-label">Đăng xuất</span>
            </button>
          </form>
        </div>
      </div>
    </aside>

    <div className="admin-main" inert={mobileOpen}>
      <header className="admin-mobile-bar">
        <button
          ref={menuToggleRef}
          type="button"
          className="admin-mobile-toggle"
          aria-expanded={mobileOpen}
          aria-controls="admin-sidebar"
          aria-label="Mở menu quản trị"
          onClick={() => setMobileOpen(true)}
        >
          <Menu size={21} aria-hidden="true" />
        </button>
        <div className="admin-mobile-title">
          <span className="admin-mobile-kicker">Quản trị Organic Green</span>
          <strong>{mobileTitle}</strong>
        </div>
        <Link href="/" target="_blank" rel="noopener noreferrer" className="admin-mobile-site-link" aria-label="Xem website (mở tab mới)" title="Xem website (mở tab mới)">
          <Globe size={18} aria-hidden="true" />
        </Link>
      </header>

      <div className="admin-route-progress" aria-hidden="true" />
      <main className="admin-content"><AdminTransitions/>
        {demo && <p className="demo-note">Môi trường nghiệm thu cục bộ. Chỉ dùng thông tin giả.</p>}
        {children}
      </main>
    </div>
  </div>;
}
