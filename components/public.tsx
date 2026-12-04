import Link from "next/link";
import type { ReactNode } from "react";
import { animals, labelFor, type Product } from "@/lib/catalog";
import { contactDetails } from "@/lib/config";

export function Breadcrumb({ items }: { items: [string | null, string][] }) {
  return <nav className="crumb" aria-label="Đường dẫn">
    <Link href="/">Trang chủ</Link>
    {items.map(([href, text], index) => <span className="crumb-item" key={index}>
      <span aria-hidden="true">/</span>
      {href ? <Link href={href}>{text}</Link> : <span aria-current="page">{text}</span>}
    </span>)}
  </nav>;
}

export function FarmPhoto({ name, alt, className }: { name: string; alt: string; className?: string }) {
  return <figure className={["feature-photo", className].filter(Boolean).join(" ")}>
    <img src={"/assets/" + name + ".webp"} alt={alt} loading="lazy" width={1536} height={1024} />
    <figcaption className="photo-label">Ảnh minh họa</figcaption>
  </figure>;
}

export function PublicMasthead({ title, crumbs, description, photo, variant = "split", children }: {
  title: ReactNode;
  crumbs: [string | null, string][];
  description?: string;
  photo?: { name: string; alt: string };
  variant?: "split" | "scene";
  children?: ReactNode;
}) {
  return <section className={"og-public-masthead og-public-masthead-" + variant}>
    <div className="og-public-wrap og-public-masthead-inner">
      <div className="og-public-masthead-copy">
        <Breadcrumb items={crumbs} />
        <h1>{title}</h1>
        {description && <p>{description}</p>}
        {children && <div className="product-actions og-public-masthead-actions">{children}</div>}
      </div>
      {photo && <FarmPhoto name={photo.name} alt={photo.alt} className="og-public-masthead-photo" />}
    </div>
  </section>;
}

export function PartnerAccessLayout({ title, description, children }: {
  title: string; description: string; children: ReactNode;
}) {
  return <div className="og-public og-partner-access">
    <div className="og-public-wrap og-public-section og-partner-access-grid">
      <FarmPhoto name="trang-trai" alt="Người chăn nuôi kiểm tra máng ăn tại trang trại" />
      <section className="detail-panel">
        <Breadcrumb items={[["/cong-dong", "Cộng đồng"], [null, title]]} />
        <h1>{title}</h1>
        <p className="dim">{description}</p>
        {children}
      </section>
    </div>
  </div>;
}

export function ProductPicture({ item, lazy = false }: { item: Product; lazy?: boolean }) {
  return item.image_url ? <img src={item.image_url} alt={"Bao bì " + item.code} loading={lazy ? "lazy" : "eager"} />
    : <span className="dim">Chưa có ảnh sản phẩm</span>;
}

export function ProductCard({ item }: { item: Product }) {
  return <Link className="product-card" href={"/san-pham/" + item.slug}>
    <div className="product-card-visual"><ProductPicture item={item} lazy /></div>
    <div className="og-product-card-copy">
      <span className="tag">{item.code}</span><h3>{item.name}</h3>
      <p>{[item.animal && animals[item.animal], item.stage].filter(Boolean).join(" · ") || item.group_name}</p>
    </div>
  </Link>;
}

export function ContactLinks() {
  const contact = contactDetails();
  if (!contact.address && !contact.phoneHref && !contact.zalo && !contact.messenger) return null;
  return <div className="contact-links">
    {contact.address && <p>{contact.address}</p>}
    <div className="product-actions">
      {contact.phoneHref && <a className="button outline" href={contact.phoneHref}>Gọi {contact.phone}</a>}
      {contact.zalo && <a className="button outline" href={contact.zalo} target="_blank" rel="noopener">Zalo</a>}
      {contact.messenger && <a className="button outline" href={contact.messenger} target="_blank" rel="noopener">Messenger</a>}
    </div>
    {contact.fromLegacy && <p className="og-public-source contact-source">Theo <a href="https://namthanhfeed.com/" target="_blank" rel="noopener">website Nam Thành Feed</a></p>}
  </div>;
}

export function ProductConsultLink({ product }: { product: Product }) {
  const query = new URLSearchParams({ "san-pham": product.slug });
  return <Link className="button" aria-label={"Nhận tư vấn " + labelFor(product)} href={"/lien-he?" + query + "#nhan-tu-van"}>
    Nhận tư vấn
  </Link>;
}
