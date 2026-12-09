"use client";

import Link from "next/link";
import { useActionState, useRef } from "react";
import { deleteProductAction } from "@/app/actions";
import type { Product } from "@/lib/catalog";

type Filters = { danhmuc: string; trangthai: string; q: string; trang: string };

export function AdminProductActions({ product, filters }: {
  product: Pick<Product, "id" | "code" | "updated_at">;
  filters: Filters;
}) {
  const [state, action, pending] = useActionState(deleteProductAction, {});
  const form = useRef<HTMLFormElement>(null);
  return <>
    <div className="admin-product-actions">
      <Link className="admin-product-icon" href={`/quan-tri/san-pham/${product.id}`}
        title={`Sửa ${product.code}`} aria-label={`Sửa ${product.code}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l12-12-4-4L4 16v4ZM14 6l4 4" /></svg>
        <span>Sửa</span>
      </Link>
      <form ref={form} action={action}>
        <input type="hidden" name="id" value={product.id} />
        <input type="hidden" name="updated_at" value={product.updated_at} />
        {Object.entries(filters).map(([name, value]) => <input type="hidden" key={name} name={name} value={value} />)}
        <button type="button" className="admin-product-icon admin-product-icon-delete"
          title={`Xóa ${product.code}`} aria-label={`Xóa ${product.code}`} disabled={pending}
          onClick={() => {
            if (window.confirm(`Xóa vĩnh viễn sản phẩm ${product.code} khỏi danh mục?`)) form.current?.requestSubmit();
          }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5" /></svg>
          <span>{pending ? "Đang xóa…" : "Xóa"}</span>
        </button>
      </form>
    </div>
    {state.error && <p className="form-message error-message admin-product-action-error" role="alert">{state.error}</p>}
  </>;
}
