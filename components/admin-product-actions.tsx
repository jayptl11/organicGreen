"use client";

import Link from "next/link";
import { useActionState } from "react";
import { changeProductTrashAction } from "@/app/actions";
import type { Product } from "@/lib/catalog";

type Filters = { danhmuc: string; trangthai: string; q: string };

export function AdminProductActions({ product, trash, filters }: {
  product: Pick<Product, "id" | "code" | "updated_at">;
  trash: boolean;
  filters: Filters;
}) {
  const [state, action, pending] = useActionState(changeProductTrashAction, {});
  const label = trash ? "Khôi phục" : "Xóa";
  return <>
    <div className="admin-product-actions">
      {!trash && <Link className="admin-product-icon" href={`/quan-tri/san-pham/${product.id}`}
        title={`Sửa ${product.code}`} aria-label={`Sửa ${product.code}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l12-12-4-4L4 16v4ZM14 6l4 4" /></svg>
        <span>Sửa</span>
      </Link>}
      <form action={action} onSubmit={(event) => {
        if (!trash && !window.confirm(`Đưa ${product.code} vào Thùng rác? Sản phẩm sẽ tạm rời khỏi danh mục.`)) {
          event.preventDefault();
        }
      }}>
        <input type="hidden" name="id" value={product.id} />
        <input type="hidden" name="updated_at" value={product.updated_at} />
        <input type="hidden" name="intent" value={trash ? "restore" : "trash"} />
        {Object.entries(filters).map(([name, value]) => <input type="hidden" key={name} name={name} value={value} />)}
        <button type="submit" className={`admin-product-icon${trash ? "" : " admin-product-icon-delete"}`}
          title={`${label} ${product.code}`} aria-label={`${label} ${product.code}`} disabled={pending}>
          {trash ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 1 2.6 6.4M3 12V6m0 6h6" /></svg> :
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5" /></svg>}
          <span>{pending ? "Đang lưu…" : label}</span>
        </button>
      </form>
    </div>
    {state.error && <p className="form-message error-message admin-product-action-error" role="alert">{state.error}</p>}
  </>;
}
