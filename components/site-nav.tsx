"use client";

import Link, { useLinkStatus } from "next/link";
import { ChevronDown, Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { articleCategories, articleCategoryUrl, type ArticleCategory } from "@/lib/article-categories";
import { catalogUrl, categories } from "@/lib/catalog";

const links = [
  ["/", "Trang chủ"],
  ["/gioi-thieu", "Giới thiệu"],
  ["/san-pham", "Sản phẩm"],
  ["/kien-thuc", "Kiến thức"],
  ["/cong-dong", "Cộng đồng"],
  ["/lien-he", "Liên hệ"],
  ["/tai-ve", "Tải về"],
] as const;

const groups = {
  "/san-pham": Object.entries(categories).map(([category, { name }]) => ({ label: name, href: catalogUrl({ danhmuc: category }) })),
  "/kien-thuc": Object.entries(articleCategories).map(([category, label]) => ({ label, href: articleCategoryUrl(category as ArticleCategory) })),
};
type NavGroup = keyof typeof groups;

function NavLabel({ label }: { label: string }) {
  const { pending } = useLinkStatus();
  return <span className="admin-link-label" data-pending={pending}>
    {label}{pending && <span className="admin-nav-spinner" aria-hidden="true" />}
  </span>;
}

export function SiteNav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<NavGroup | null>(null);
  const [hiddenOnScroll, setHiddenOnScroll] = useState(false);
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const publicSite = !path.startsWith("/quan-tri");

  function closeNavigation() {
    setOpen(false);
    setActiveGroup(null);
  }

  useEffect(() => {
    setHiddenOnScroll(false);
    if (!publicSite || open || activeGroup) return;

    let hidden = false;
    let scrollEdge = Math.max(0, window.scrollY);
    function updateVisibility() {
      const scrollY = Math.max(0, window.scrollY);
      scrollEdge = hidden ? Math.max(scrollEdge, scrollY) : Math.min(scrollEdge, scrollY);

      if (hidden) {
        if (scrollY > 16 && scrollEdge - scrollY < 8) return;
      } else if (scrollY - scrollEdge < 12 || scrollY < (header.current?.offsetHeight ?? 0)) {
        return;
      }

      hidden = !hidden;
      scrollEdge = scrollY;
      setHiddenOnScroll(hidden);
    }

    window.addEventListener("scroll", updateVisibility, { passive: true });
    return () => window.removeEventListener("scroll", updateVisibility);
  }, [activeGroup, open, path, publicSite]);

  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open && !activeGroup) return;
    function closeMenus() {
      setOpen(false);
      setActiveGroup(null);
    }
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) closeMenus();
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (activeGroup) {
        menu.current?.querySelector<HTMLButtonElement>('.site-nav-group-toggle[aria-expanded="true"]')?.focus({ preventScroll: true });
        setActiveGroup(null);
      } else {
        closeMenus();
        toggle.current?.focus({ preventScroll: true });
      }
    }
    const compact = window.matchMedia("(max-width: 1000px)");
    compact.addEventListener("change", closeMenus);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      compact.removeEventListener("change", closeMenus);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [activeGroup, open]);

  return <header ref={header} className={"masthead" + (publicSite ? " masthead-public" : "")}
    data-scroll-hidden={publicSite && hiddenOnScroll && !open && !activeGroup ? "true" : undefined}>
    <div className="wrap header-inner">
      <Link href="/" className={publicSite ? "brand brand-meadow-logo" : "brand"} aria-label="Organic Green, trang chủ" onClick={closeNavigation}>
        <img src="/assets/organic-green.png" alt="Organic Green" width={161} height={38} />
      </Link>
      <nav ref={menu} id="site-navigation" className={open ? "open" : ""} aria-label="Điều hướng chính">
        {links.filter(([href]) => publicSite || (href !== "/" && href !== "/tai-ve")).map(([href, label]) => {
          const current = path === href || (href !== "/" && path.startsWith(href + "/"));
          if (href === "/san-pham" || href === "/kien-thuc") {
            const expanded = activeGroup === href;
            const id = `site-submenu${href.replace("/", "-")}`;
            return <div className="site-nav-group" key={href}>
              <button className="site-nav-group-toggle" type="button" aria-expanded={expanded} aria-controls={id}
                data-active={current || undefined} onClick={() => setActiveGroup(expanded ? null : href)}>
                {label} <ChevronDown size={13} aria-hidden="true" />
              </button>
              <div className="site-nav-submenu" id={id} hidden={!expanded}>
                {groups[href].map(item => <Link key={item.href} href={item.href} prefetch={false} onClick={closeNavigation}>
                  <NavLabel label={item.label} />
                </Link>)}
              </div>
            </div>;
          }
          return <Link key={href} href={href} className="site-nav-link"
            prefetch={hoveredPath === href && path !== href ? true : undefined}
            onPointerEnter={(event) => { if (event.pointerType === "mouse") setHoveredPath(href); }} onClick={closeNavigation}
            aria-current={current ? "page" : undefined}><NavLabel label={label} /></Link>;
        })}
      </nav>
      <Link className="button header-contact"
        href="/lien-he#nhan-tu-van" onClick={closeNavigation}>
        Nhận tư vấn <span aria-hidden="true">↗</span>
      </Link>
      <button ref={toggle} type="button" className="menu-toggle" aria-expanded={open} aria-controls="site-navigation"
        aria-label={open ? "Đóng menu" : "Mở menu"} onClick={() => open ? closeNavigation() : setOpen(true)}>
        {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
      </button>
    </div>
    {publicSite && <span className="brand-meadow" aria-hidden="true">
      <span className="brand-meadow-animal brand-meadow-rooster"><span className="brand-meadow-sprite" /></span>
      <span className="brand-meadow-animal brand-meadow-piglet"><span className="brand-meadow-sprite" /></span>
      <span className="brand-meadow-animal brand-meadow-ducks"><span className="brand-meadow-sprite" /></span>
    </span>}
  </header>;
}
