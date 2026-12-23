import Link from "next/link";
import { ProductForm } from "@/components/admin-forms";
import { adminListReturn } from "@/lib/admin-list-links";
import { param, type Query } from "@/lib/catalog";

export default async function NewProduct({ searchParams }: { searchParams: Promise<Query> }) {
  const back = adminListReturn(param(await searchParams, "ve"), "/quan-tri/san-pham");
  return <>
    <Link href={back} className="inline-link">← Quản lý sản phẩm</Link>
    <h1>Thêm sản phẩm</h1>
    <section className="detail-panel admin-panel"><ProductForm listHref={back} /></section>
  </>;
}

export const metadata = { title: "Thêm sản phẩm" };
