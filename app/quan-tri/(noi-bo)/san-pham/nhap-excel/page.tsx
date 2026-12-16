import Link from "next/link";
import { ExcelImport } from "@/components/excel-import";

export default function ImportPage() {
  return <>
    <Link className="inline-link" href="/quan-tri/san-pham">← Quản lý sản phẩm</Link>
    <h1>Nhập sản phẩm từ Excel</h1>
    <p className="dim">Dùng mã sản phẩm đang có nếu muốn cập nhật. Sản phẩm mới sẽ được lưu nháp để quản trị viên kiểm tra trước khi đăng.</p>
    <section className="detail-panel admin-panel excel-steps" aria-label="Các bước nhập sản phẩm">
      <ol>
        <li><a className="inline-link" href="/mau-nhap-san-pham.xlsx" download>Tải mẫu Excel</a>.</li>
        <li>Điền thông tin vào trang tính <strong>Sản phẩm</strong>. Thay hoặc xóa dòng ví dụ.</li>
        <li>Ở cột <strong>Chi tiết</strong>, nếu muốn hiển thị đẹp theo từng khối trên web, có thể xuống dòng theo mẫu: <code>Chỉ tiêu dinh dưỡng: …</code>, <code>Nguyên liệu chính: …</code>, <code>Hướng dẫn sử dụng: …</code>, <code>Bảo quản: …</code>.</li>
        <li>Chọn tệp đã điền, kiểm tra danh sách và bấm <strong>Xác nhận nhập</strong>.</li>
      </ol>
      <ExcelImport />
    </section>
  </>;
}
