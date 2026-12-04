"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const links = [
  ["/", "Trang chủ"],
  ["/gioi-thieu", "Giới thiệu"],
  ["/san-pham", "Sản phẩm"],
  ["/cong-dong", "Cộng đồng"],
  ["/lien-he", "Liên hệ"],
];

export function SiteNav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const publicSite = !path.startsWith("/quan-tri");
  return <header className={"masthead" + (publicSite ? " masthead-public" : "")}>
    {publicSite && <div className="og-masthead-top">
      <div className="wrap">
        <Link href="/gioi-thieu">Chuỗi Organic Green</Link>
        <Link href="/lien-he#nhan-tu-van">Tư vấn chăn nuôi</Link>
      </div>
    </div>}
    <div className="wrap header-inner">
      <Link href="/" className="brand" aria-label="Organic Green, trang chủ">
        <img src="/assets/organic-green.png" alt="Organic Green" width={161} height={38} />
      </Link>
      <nav id="site-navigation" className={open ? "open" : ""} aria-label="Điều hướng chính">
        {links.filter(([href]) => publicSite || href !== "/").map(([href, label]) => <Link key={href} href={href} onClick={() => setOpen(false)}
          aria-current={path === href || path.startsWith(href + "/") ? "page" : undefined}>{label}</Link>)}
      </nav>
      <Link className={"button header-contact" + (publicSite ? " og-home-glass og-home-glass-gold" : "")}
        href="/lien-he#nhan-tu-van" onClick={() => setOpen(false)}>
        Nhận tư vấn <span aria-hidden="true">↗</span>
      </Link>
      <button type="button" className="menu-toggle" aria-expanded={open} aria-controls="site-navigation"
        aria-label={open ? "Đóng menu" : "Mở menu"} onClick={() => setOpen(!open)}><span /><span /></button>
    </div>
  </header>;
}
