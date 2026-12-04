import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { ContactLinks, PublicMasthead } from "@/components/public";
import { ConsultForm } from "@/components/consult-form";
import { labelFor, param, type Query } from "@/lib/catalog";
import { localDemo } from "@/lib/config";
import { publishedProduct } from "@/lib/data";

export const metadata: Metadata = {
  title: "Liên hệ và nhận tư vấn", description: "Gửi yêu cầu để Organic Green tư vấn sản phẩm cho trang trại.",
  alternates: { canonical: "/lien-he" },
};

export default async function Contact({ searchParams }: { searchParams: Promise<Query> }) {
  const slug = param(await searchParams, "san-pham");
  const product = slug ? await publishedProduct(slug) : null;
  return <div className="og-public og-contact">
    <PublicMasthead title={<>Liên hệ và <em>nhận tư vấn</em></>} crumbs={[[null, "Liên hệ"]]}
      variant="scene" photo={{ name: "home/toan-canh", alt: "Toàn cảnh trang trại chăn nuôi giữa đồng bằng Bắc Bộ" }} />
    <div className="og-public-wrap og-public-section contact-layout og-contact-layout">
      <section className="og-contact-company">
        <h2>Organic Green</h2>
        <p>Công ty TNHH Thực phẩm sạch Organic Green</p>
        <p className="dim">Cho chúng tôi biết vật nuôi, giai đoạn nuôi hoặc mã sản phẩm bạn quan tâm.</p>
        <ContactLinks />
      </section>
      <section className="detail-panel" id="nhan-tu-van">
        <h2>Gửi yêu cầu tư vấn</h2>
        <ConsultForm key={product?.id || "general"} product={product ? labelFor(product) : ""} slug={product?.slug || ""}
          submission={randomUUID()} demo={localDemo()} />
      </section>
    </div>
  </div>;
}
