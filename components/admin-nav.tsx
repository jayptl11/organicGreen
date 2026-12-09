"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const links = [
  ["/quan-tri/noi-dung", "Nội dung website"],
  ["/quan-tri/bai-viet", "Bài viết website"],
  ["/quan-tri/san-pham", "Sản phẩm"],
  ["/quan-tri/yeu-cau", "Yêu cầu tư vấn"],
  ["/quan-tri/doi-tac", "Đối tác"],
  ["/quan-tri/kiem-duyet", "Kiểm duyệt"],
  ["/quan-tri/ai", "Cấu hình AI"],
] as const;

function AdminLinkLabel({ label }: { label: string }) {
  const { pending } = useLinkStatus();
  return <span className="admin-link-label" data-pending={pending}>
    {label}
    {pending && <span className="admin-nav-spinner" aria-hidden="true" />}
  </span>;
}

export function AdminNav({ children }: { children: ReactNode }) {
  const path = usePathname();
  return <nav className="filters" aria-label="Điều hướng quản trị">
    {links.map(([href, label]) => <Link key={href} className="chip admin-nav-link" href={href}
      aria-current={path === href || path.startsWith(href + "/") ? "page" : undefined}>
      <AdminLinkLabel label={label} />
    </Link>)}
    {children}
  </nav>;
}
