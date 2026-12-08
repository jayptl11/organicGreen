"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const links = [
  ["/", "Trang chủ"],
  ["/gioi-thieu", "Giới thiệu"],
  ["/san-pham", "Sản phẩm"],
  ["/kien-thuc", "Kiến thức"],
  ["/cong-dong", "Cộng đồng"],
  ["/lien-he", "Liên hệ"],
  ["/tai-ve", "Tải về"],
];

export function SiteNav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const publicSite = !path.startsWith("/quan-tri");

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector("a")?.focus({ preventScroll: true });
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      setOpen(false);
      toggle.current?.focus({ preventScroll: true });
    }
    const compact = window.matchMedia("(max-width: 900px)");
    const closeOnResize = () => setOpen(false);
    compact.addEventListener("change", closeOnResize);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      compact.removeEventListener("change", closeOnResize);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return <header ref={header} className={"masthead" + (publicSite ? " masthead-public" : "")}>
    {publicSite && <div className="og-masthead-top">
      <div className="wrap">
        <Link href="/gioi-thieu">Chuỗi Organic Green</Link>
        <Link href="/lien-he#nhan-tu-van">Tư vấn chăn nuôi</Link>
      </div>
    </div>}
    <div className="wrap header-inner">
      <Link href="/" className={publicSite ? "brand brand-farm" : "brand"} aria-label="Organic Green, trang chủ" onClick={() => setOpen(false)}>
        <img src="/assets/organic-green.png" alt="Organic Green" width={161} height={38} />
        {publicSite && <span className="brand-farm-scene" aria-hidden="true">
          <span className="brand-farm-puddle" />
          <span className="brand-farm-animal brand-farm-chickens"><span className="brand-farm-sprite" /></span>
          <span className="brand-farm-animal brand-farm-piglets"><span className="brand-farm-sprite" /></span>
          <span className="brand-farm-animal brand-farm-ducklings"><span className="brand-farm-sprite" /></span>
        </span>}
      </Link>
      <nav ref={menu} id="site-navigation" className={open ? "open" : ""} aria-label="Điều hướng chính">
        {links.filter(([href]) => publicSite || (href !== "/" && href !== "/tai-ve")).map(([href, label]) => <Link key={href} href={href}
          prefetch={hoveredPath === href && path !== href ? true : undefined}
          onPointerEnter={(event) => { if (event.pointerType === "mouse") setHoveredPath(href); }} onClick={() => setOpen(false)}
          aria-current={path === href || path.startsWith(href + "/") ? "page" : undefined}>{label}</Link>)}
      </nav>
      <Link className="button header-contact"
        href="/lien-he#nhan-tu-van" onClick={() => setOpen(false)}>
        Nhận tư vấn <span aria-hidden="true">↗</span>
      </Link>
      <button ref={toggle} type="button" className="menu-toggle" aria-expanded={open} aria-controls="site-navigation"
        aria-label={open ? "Đóng menu" : "Mở menu"} onClick={() => setOpen(!open)}>
        {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
      </button>
    </div>
  </header>;
}
