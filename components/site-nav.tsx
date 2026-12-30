"use client";

import Link, { useLinkStatus } from "next/link";
import { ChevronDown, Menu, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import { ConsultationLink } from "./consultation-dialog";
import { HeaderCommunityAccount } from "./community-account";
import { articleCategories, articleCategoryUrl } from "@/lib/article-categories";
import { catalogUrl, categories } from "@/lib/catalog";

const links = [
  ["/", "Trang chủ"],
  ["/gioi-thieu", "Giới thiệu"],
  ["/san-pham", "Sản phẩm"],
  ["/kien-thuc", "Tin tức"],
  ["/tuyen-dung", "Tuyển dụng"],
  ["/cong-dong", "Cộng đồng"],
  ["/lien-he", "Liên hệ"],
  ["/tai-ve", "Tải về"],
] as const;

const groups = {
  "/san-pham": Object.entries(categories).map(([category, { name }]) => ({ label: name, href: catalogUrl({ danhmuc: category }) })),
  "/kien-thuc": (["thong-tin-thi-truong", "kien-thuc"] as const)
    .map(category => ({ label: articleCategories[category], href: articleCategoryUrl(category) })),
};
type NavGroup = keyof typeof groups;
const compactNavigation = "(max-width: 1120px)";

function NavLabel({ label }: { label: string }) {
  const { pending } = useLinkStatus();
  return <span className="admin-link-label" data-pending={pending}>
    {label}{pending && <span className="admin-nav-spinner" aria-hidden="true" />}
  </span>;
}

function RecruitmentLink({ onClick }: { onClick: () => void }) {
  const path = usePathname();
  const selected = useSearchParams().get("muc");
  const current = path === "/kien-thuc" && selected === "tuyen-dung";
  return <Link className="site-nav-link" href={articleCategoryUrl("tuyen-dung")} prefetch={false} onClick={onClick}
    aria-current={current ? "page" : undefined}><NavLabel label={articleCategories["tuyen-dung"]} /></Link>;
}

export function SiteNav() {
  const path = usePathname();
  const logoCurve = useId();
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
    const compact = window.matchMedia(compactNavigation);
    compact.addEventListener("change", closeMenus);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      compact.removeEventListener("change", closeMenus);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [activeGroup, open]);

  const navLinks = links.filter(([href]) => href !== "/tai-ve" && (publicSite || href !== "/")).map(([href, label]) => {
    const current = path === href || (href !== "/" && path.startsWith(href + "/"));
    if (href === "/san-pham" || href === "/kien-thuc") {
      const expanded = activeGroup === href;
      const news = href === "/kien-thuc";
      const id = `site-submenu-${href.slice(1)}`;
      return <div className="site-nav-group" key={href}>
        <button className="site-nav-group-toggle" type="button" aria-expanded={expanded} aria-controls={id}
          data-active={(!news && current) || undefined} onClick={() => setActiveGroup(expanded ? null : href)}>
          {label}<ChevronDown size={13} aria-hidden="true" />
        </button>
        <div className="site-nav-submenu" id={id} hidden={!expanded}>
          {groups[href].map(item => <Link key={item.href} href={item.href} prefetch={false} onClick={closeNavigation}>
            <NavLabel label={item.label} />
          </Link>)}
        </div>
      </div>;
    }
    if (href === "/tuyen-dung") return <Suspense key={href}
      fallback={<Link className="site-nav-link" href={articleCategoryUrl("tuyen-dung")} prefetch={false} onClick={closeNavigation}>{label}</Link>}>
      <RecruitmentLink onClick={closeNavigation} />
    </Suspense>;
    return <Link key={href} href={href} className="site-nav-link"
      prefetch={hoveredPath === href && path !== href ? true : undefined}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHoveredPath(href); }} onClick={closeNavigation}
      aria-current={current ? "page" : undefined}><NavLabel label={label} /></Link>;
  });

  return <header ref={header} className={"masthead" + (publicSite ? " masthead-public" : "")}
    data-scroll-hidden={publicSite && hiddenOnScroll && !open && !activeGroup ? "true" : undefined}>
    <div className="wrap header-inner">
      <Link href="/" className={publicSite ? "brand brand-meadow-logo" : "brand"}
        aria-label={publicSite ? "Nam Thành · Thức ăn chăn nuôi, trang chủ" : "Organic Green, trang chủ"} onClick={closeNavigation}>
        {publicSite ? <>
          <img src="/assets/home/nt-vina-outro.webp" alt="" width={280} height={170} />
          <svg className="brand-meadow-caption" viewBox="0 0 120 30" aria-hidden="true">
            <path id={logoCurve} d="M 7 7 Q 60 40 113 7" fill="none" />
            <text textAnchor="middle"><textPath href={`#${logoCurve}`} startOffset="50%">THỨC ĂN CHĂN NUÔI</textPath></text>
          </svg>
        </> : <img src="/assets/organic-green.png" alt="Organic Green" width={161} height={38} />}
      </Link>
      <nav ref={menu} id="site-navigation" className={open ? "open" : ""} aria-label="Điều hướng chính">
        {publicSite ? <>
          <div className="public-nav-section">{navLinks.slice(0, 4)}</div>
          <div className="public-nav-section">
            {navLinks.slice(4)}
            <Suspense fallback={null}><HeaderCommunityAccount /></Suspense>
          </div>
        </> : navLinks}
      </nav>
      <ConsultationLink className="button header-contact" onOpen={closeNavigation}>
        Nhận tư vấn <span aria-hidden="true">↗</span>
      </ConsultationLink>
      <button ref={toggle} type="button" className="menu-toggle" aria-expanded={open} aria-controls="site-navigation"
        aria-label={open ? "Đóng menu" : "Mở menu"} onClick={() => open ? closeNavigation() : setOpen(true)}>
        {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
      </button>
    </div>
    {publicSite && <span className="brand-meadow" aria-hidden="true">
      <span className="season-right" />
      <span className="brand-meadow-animal brand-meadow-rooster"><span className="brand-meadow-sprite" /></span>
      <span className="brand-meadow-animal brand-meadow-piglet"><span className="brand-meadow-sprite" /></span>
      <span className="brand-meadow-animal brand-meadow-ducks"><span className="brand-meadow-sprite" /></span>
    </span>}
  </header>;
}
