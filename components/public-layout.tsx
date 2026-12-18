import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

export function Breadcrumb({ items }: { items: [string | null, string][] }) {
  const parent = items.findLast(([href]) => href !== null);
  return <nav className="crumb" aria-label="Đường dẫn">
    <Link className="crumb-back" href={parent?.[0] ?? "/"} aria-label={`Quay lại · ${parent?.[1] ?? "Trang chủ"}`}>
      <ArrowLeft size={16} aria-hidden="true" /> Quay lại
    </Link>
    <Link href="/">Trang chủ</Link>
    {items.map(([href, text], index) => <span className="crumb-item" key={index}>
      <span aria-hidden="true">/</span>
      {href ? <Link href={href}>{text}</Link> : <span aria-current="page">{text}</span>}
    </span>)}
  </nav>;
}

type Photo = { alt: string } & ({ src: string; name?: never } | { name: string; src?: never });

export function FarmPhoto({ name, src, alt, className }: Photo & { className?: string }) {
  return <figure className={["feature-photo", className].filter(Boolean).join(" ")}>
    <img src={src ?? `/assets/${name}.webp`} alt={alt} loading="lazy" width={1536} height={1024} />
  </figure>;
}

export function PublicMasthead({ title, crumbs, description, photo, variant = "split", children }: {
  title: ReactNode;
  crumbs: [string | null, string][];
  description?: string;
  photo?: Photo;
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
      {photo && <FarmPhoto {...photo} className="og-public-masthead-photo" />}
    </div>
  </section>;
}
