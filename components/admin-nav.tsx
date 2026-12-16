"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  Globe,
  History,
  KeyRound,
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
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

type AdminNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

type AdminNavGroup = {
  heading: string;
  items: readonly AdminNavItem[];
};

const navGroups: readonly AdminNavGroup[] = [
  {
    heading: "Website",
    items: [
      { href: "/quan-tri/noi-dung", label: "Nội dung website", icon: LayoutTemplate },
      { href: "/quan-tri/bai-viet", label: "Bài viết website", icon: FileText },
    ],
  },
  {
    heading: "Sản phẩm & Tư vấn",
    items: [
      { href: "/quan-tri/san-pham", label: "Sản phẩm", icon: Package },
      { href: "/quan-tri/yeu-cau", label: "Yêu cầu tư vấn", icon: MessageSquareText },
    ],
  },
  {
    heading: "Cộng đồng & AI",
    items: [
      { href: "/quan-tri/doi-tac", label: "Đối tác", icon: Users },
      { href: "/quan-tri/kiem-duyet", label: "Kiểm duyệt", icon: ShieldCheck },
      { href: "/quan-tri/lich-su-chat", label: "Lịch sử chat", icon: History },
      { href: "/quan-tri/ai", label: "Cấu hình AI", icon: SlidersHorizontal },
      { href: "/quan-tri/bai-viet-ai", label: "Bài viết AI", icon: PenTool },
    ],
  },
];

const allNavItems = navGroups.flatMap((group) => group.items);

function AdminNavItemContent({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  const { pending } = useLinkStatus();
  return <>
    <span className="admin-sidebar-icon" aria-hidden="true">
      <Icon size={18} strokeWidth={1.9} />
    </span>
    <span className="admin-sidebar-label" data-pending={pending}>
      {label}
    </span>
    {pending && <span className="admin-nav-spinner admin-sidebar-spinner" aria-hidden="true" />}
  </>;
}

function initialFor(email: string) {
  const trimmed = email.trim();
  return trimmed ? trimmed[0].toUpperCase() : "Q";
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
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const closeDrawerRef = useRef<HTMLButtonElement>(null);
  const wasMobileOpen = useRef(false);

  const activeItem = allNavItems.find(({ href }) => path === href || path.startsWith(href + "/"));

  useEffect(() => {
    setMobileOpen(false);
  }, [path]);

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
        <Link href="/quan-tri/san-pham" className="admin-sidebar-brand" title="Quản trị Organic Green" onClick={() => setMobileOpen(false)}>
          <span className="admin-sidebar-logo">
            <img src="/assets/organic-green.png" alt="Organic Green" width={132} height={31} />
          </span>
          <span className="admin-sidebar-badge">Quản trị</span>
        </Link>

        <button
          type="button"
          className="admin-sidebar-collapse"
          aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
          title={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
          aria-pressed={collapsed}
          onClick={() => setCollapsed((value) => !value)}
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

      <nav className="admin-sidebar-nav" aria-label="Điều hướng quản trị">
        {navGroups.map((group) => <div key={group.heading} className="admin-sidebar-group">
          <p className="admin-sidebar-group-title">{group.heading}</p>
          <ul className="admin-sidebar-list">
            {group.items.map(({ href, label, icon }) => {
              const current = path === href || path.startsWith(href + "/");
              return <li key={href}>
                <Link
                  href={href}
                  className="admin-nav-link admin-sidebar-link"
                  aria-current={current ? "page" : undefined}
                  title={collapsed ? label : undefined}
                  onClick={() => setMobileOpen(false)}
                >
                  <AdminNavItemContent icon={icon} label={label} />
                </Link>
              </li>;
            })}
          </ul>
        </div>)}
      </nav>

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
            title={collapsed ? "Đổi mật khẩu" : undefined} onClick={() => setMobileOpen(false)}>
            <span className="admin-sidebar-icon" aria-hidden="true"><KeyRound size={17} strokeWidth={1.9} /></span>
            <span className="admin-sidebar-label">Đổi mật khẩu</span>
          </Link>
          <Link href="/" className="admin-sidebar-action" title={collapsed ? "Xem website" : undefined}>
            <span className="admin-sidebar-icon" aria-hidden="true"><Globe size={17} strokeWidth={1.9} /></span>
            <span className="admin-sidebar-label">Xem website</span>
          </Link>
          <form action={logoutAction} className="admin-sidebar-logout-form">
            <button type="submit" className="admin-sidebar-action admin-sidebar-logout" title={collapsed ? "Đăng xuất" : undefined}>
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
          <strong>{activeItem?.label ?? "Tổng quan"}</strong>
        </div>
        <Link href="/" className="admin-mobile-site-link" aria-label="Xem website" title="Xem website">
          <Globe size={18} aria-hidden="true" />
        </Link>
      </header>

      <div className="admin-content">
        {demo && <p className="demo-note">Môi trường nghiệm thu cục bộ. Chỉ dùng thông tin giả.</p>}
        {children}
      </div>
    </div>
  </div>;
}
