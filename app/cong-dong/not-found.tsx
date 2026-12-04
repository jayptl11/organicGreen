import Link from "next/link";

export default function CommunityNotFound() {
  return <div className="og-public">
    <div className="og-public-wrap og-public-section">
      <h1>Bài viết chưa có sẵn</h1>
      <Link className="button error-return" href="/cong-dong">Quay lại Nhật ký trang trại</Link>
    </div>
  </div>;
}
