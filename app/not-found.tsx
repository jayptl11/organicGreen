import Link from "next/link";

export default function NotFound() {
  return <div className="wrap page">
    <h1>Không tìm thấy trang</h1>
    <p className="dim">Đường dẫn có thể đã thay đổi. Bạn có thể quay về Trang chủ hoặc tìm trong danh mục sản phẩm.</p>
    <div className="product-actions error-return">
      <Link className="button" href="/">Về Trang chủ</Link>
      <Link className="button outline" href="/san-pham">Xem sản phẩm</Link>
    </div>
  </div>;
}
