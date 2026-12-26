import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Nội dung website" };

const pages = [
  { path: "/", title: "Trang chủ", description: "Sửa chữ của ba cảnh mở đầu, ảnh, lời giới thiệu và sáu chặng hành trình." },
  { path: "/gioi-thieu", title: "Giới thiệu", description: "Sửa câu chuyện doanh nghiệp, mốc thời gian và ảnh." },
  { path: "/lien-he", title: "Liên hệ", description: "Cập nhật hotline, địa chỉ và các kênh nhắn tin." },
];

export default function EditorialHub() {
  return <>
    <h1>Nội dung website</h1>
    <p className="dim">Mở trang, chọn phần cần sửa rồi xem trước thay đổi ngay trên trang.</p>
    <p className="dim">Sản phẩm và bài viết trên Trang chủ được lấy từ các mục quản lý tương ứng. Mốc thời gian và đơn vị thành viên được sửa trong trang Giới thiệu; chân trang và kênh liên hệ được sửa trong trang Liên hệ.</p>
    <ul className="admin-page-list">
      {pages.map(({ path, title, description }) => <li key={path} className="detail-panel">
        <div><h2>{title}</h2><p>{description}</p></div>
        <Link className="button outline" href={`${path}?chinh-sua=1`} aria-label={`Chỉnh sửa ${title}`}>Chỉnh sửa trang</Link>
      </li>)}
    </ul>
  </>;
}
