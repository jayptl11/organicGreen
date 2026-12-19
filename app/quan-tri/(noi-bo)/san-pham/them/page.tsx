import Link from "next/link";
import { ProductForm } from "@/components/admin-forms";

export default function NewProduct() {
  return <>
    <Link href="/quan-tri/san-pham" className="inline-link">← Quản lý sản phẩm</Link>
    <h1>Thêm sản phẩm</h1>
    <section className="detail-panel admin-panel"><ProductForm /></section>
  </>;
}

export const metadata = { title: "Thêm sản phẩm" };
