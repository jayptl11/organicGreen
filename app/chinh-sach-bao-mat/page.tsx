import type { Metadata } from "next";
import { Breadcrumb } from "@/components/public";
import privacy from "@/content/nam-thanh-privacy.json";

export const metadata: Metadata = {
  title: "Chính sách bảo mật",
  description: "Chính sách thu thập, sử dụng và bảo vệ thông tin khách hàng, đối tác trên website Organic Green.",
  alternates: { canonical: "/chinh-sach-bao-mat" },
};

export default function PrivacyPolicyPage() {
  return <article className="og-public og-knowledge">
    <div className="og-public-wrap og-public-section legacy-reading">
      <Breadcrumb items={[["/gioi-thieu", "Giới thiệu"], [null, "Chính sách bảo mật"]]} />
      <h1>Chính sách bảo mật</h1>
      <div className="legacy-body" dangerouslySetInnerHTML={{ __html: privacy.body }} />
    </div>
  </article>;
}
