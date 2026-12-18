import Link from "next/link";

export default function CommunityNotFound() {
  return <div className="og-public">
    <div className="og-public-wrap og-public-section">
      <div className="empty">
        <h1>Nội dung chưa có sẵn</h1>
        <p>Bài viết hoặc hồ sơ bạn tìm có thể đã bị gỡ, đang ẩn hoặc đường dẫn chưa chính xác.</p>
        <Link className="button" href="/cong-dong">Quay lại Cộng đồng</Link>
      </div>
    </div>
  </div>;
}
