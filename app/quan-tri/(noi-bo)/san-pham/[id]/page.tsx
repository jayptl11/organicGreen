import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/admin-forms";
import { productForAdmin, uuid } from "@/lib/data";

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const product = await productForAdmin(id);
  if (!product || product.deleted_at) notFound();
  return <>
    <Link href="/quan-tri/san-pham" className="inline-link">← Quản lý sản phẩm</Link>
    <h1>Sửa sản phẩm {product.code}</h1>
    {product.status === "published" && <Link className="inline-link" href={"/san-pham/" + product.slug} target="_blank" rel="noopener noreferrer">Xem sản phẩm công khai ↗</Link>}
    <section className="detail-panel admin-panel"><ProductForm product={product} /></section>
  </>;
}

export const metadata = { title: "Sửa sản phẩm" };
