import Link from "next/link";

export default function NotFound() {
  return <div className="wrap page">
    <h1>Trang này chưa có sẵn</h1>
    <p className="dim">Bạn có thể tìm sản phẩm khác trong danh mục.</p>
    <Link className="button error-return" href="/san-pham">Xem danh mục</Link>
  </div>;
}
