import Link from "next/link";
import { ExcelImport } from "@/components/excel-import";

export default function ImportPage() {
  return <>
    <Link className="inline-link" href="/quan-tri/san-pham">← Quản lý sản phẩm</Link>
    <h1>Nhập sản phẩm từ Excel</h1>
    <p className="dim">Đối chiếu theo mã sản phẩm. Dòng mới được lưu ở trạng thái Nháp.</p>
    <section className="detail-panel admin-panel">
      <a className="button outline" href="/mau-nhap-san-pham.xlsx" download>Tải mẫu Excel ↓</a>
      <ExcelImport />
    </section>
  </>;
}
