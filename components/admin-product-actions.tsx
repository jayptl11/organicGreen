"use client";

import Link from "next/link";
import { Ellipsis, ExternalLink, EyeOff, Pencil, Send, Trash2 } from "lucide-react";
import { useActionState, useRef } from "react";
import { deleteProductAction, toggleProductStatusAction } from "@/app/actions";
import type { Product } from "@/lib/catalog";
import { adminDetailHref } from "@/lib/admin-list-links";

type Filters = { danhmuc: string; trangthai: string; q: string; trang: string };

export function AdminProductActions({ product, filters, listHref }: {
  product: Pick<Product, "id" | "slug" | "code" | "status" | "updated_at">;
  filters: Filters;
  listHref: string;
}) {
  const [deleteState, deleteAction, deleting] = useActionState(deleteProductAction, {});
  const [toggleState, toggleAction, toggling] = useActionState(toggleProductStatusAction, {});
  const deleteForm = useRef<HTMLFormElement>(null);
  const toggleForm = useRef<HTMLFormElement>(null);
  const published = product.status === "published";
  const nextStatus = published ? "hidden" : "published";

  return <>
    <div className="admin-product-actions">
      <Link className="admin-product-icon" href={adminDetailHref(`/quan-tri/san-pham/${product.id}`, listHref)}
        title={`Sửa ${product.code}`} aria-label={`Sửa ${product.code}`}>
        <Pencil size={15} strokeWidth={1.85} aria-hidden="true" />
        <span>Sửa</span>
      </Link>
      <details className="admin-product-menu"><summary aria-label={`Thao tác khác cho ${product.code}`}><Ellipsis size={20} aria-hidden="true" /></summary>
      <div className="admin-product-menu-items">
      {published && product.slug ? (
        <Link className="admin-product-icon admin-article-icon-public" href={`/san-pham/${product.slug}`}
          target="_blank" rel="noopener noreferrer" title={`Xem công khai ${product.code}`} aria-label={`Xem công khai ${product.code}`}>
          <ExternalLink size={15} strokeWidth={1.85} aria-hidden="true" />
          <span>Mở</span>
        </Link>
      ) : null}
      <form ref={toggleForm} action={toggleAction}>
        <input type="hidden" name="id" value={product.id} />
        <input type="hidden" name="updated_at" value={product.updated_at} />
        <input type="hidden" name="status" value={nextStatus} />
        <button type="button"
          className={"admin-product-icon" + (published ? " admin-article-icon-hide" : " admin-article-icon-publish")}
          title={published ? `Ẩn ${product.code}` : `Bật công khai ${product.code}`}
          aria-label={published ? `Ẩn ${product.code}` : `Bật công khai ${product.code}`}
          disabled={toggling || deleting}
          onClick={() => {
            const msg = published
              ? `Ẩn sản phẩm ${product.code} khỏi danh mục công khai?`
              : `Bật công khai sản phẩm ${product.code} lên website?`;
            if (window.confirm(msg)) toggleForm.current?.requestSubmit();
          }}>
          {published ? <EyeOff size={15} strokeWidth={1.85} aria-hidden="true" /> : <Send size={14} strokeWidth={1.85} aria-hidden="true" />}
          <span>{toggling ? "Đang…" : published ? "Ẩn" : "Đăng"}</span>
        </button>
      </form>
      <form ref={deleteForm} action={deleteAction}>
        <input type="hidden" name="id" value={product.id} />
        <input type="hidden" name="updated_at" value={product.updated_at} />
        {Object.entries(filters).map(([name, value]) => <input type="hidden" key={name} name={name} value={value} />)}
        <button type="button" className="admin-product-icon admin-product-icon-delete"
          title={`Xóa ${product.code}`} aria-label={`Xóa ${product.code}`} disabled={deleting || toggling}
          onClick={() => {
            if (window.confirm(`Xóa vĩnh viễn sản phẩm ${product.code} khỏi danh mục?`)) deleteForm.current?.requestSubmit();
          }}>
          <Trash2 size={15} strokeWidth={1.85} aria-hidden="true" />
          <span>{deleting ? "Đang…" : "Xóa"}</span>
        </button>
      </form>
      </div></details>
    </div>
    {(deleteState.error || toggleState.error) && (
      <p className="form-message error-message admin-product-action-error" role="alert">{deleteState.error || toggleState.error}</p>
    )}
  </>;
}
