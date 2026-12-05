import type { Metadata } from "next";
import { Breadcrumb } from "@/components/public";
import privacy from "@/content/nam-thanh-privacy.json";

export const metadata: Metadata = { title: "Chính sách bảo mật lưu trữ", robots: { index: false, follow: true } };

export default function ArchivedPrivacy() {
  return <article className="og-public og-knowledge">
    <div className="og-public-wrap og-public-section legacy-reading">
      <Breadcrumb items={[["/gioi-thieu", "Giới thiệu"], [null, "Chính sách bảo mật lưu trữ"]]} />
      <h1>Chính sách bảo mật lưu trữ</h1>
      <p className="legacy-note">Bản lưu nguyên nội dung từ website cũ Nam Thành Feed.</p>
      <div className="legacy-body" dangerouslySetInnerHTML={{ __html: privacy.body }} />
      <p className="legacy-source">Nguồn <a href={privacy.source} rel="noopener noreferrer" target="_blank">Nam Thành Feed ↗</a></p>
    </div>
  </article>;
}
