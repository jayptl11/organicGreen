import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { ContactContent } from "@/components/editorial-pages";
import { ConsultForm } from "@/components/consult-form";
import { labelFor, param, type Query } from "@/lib/catalog";
import { contactDetails, localDemo } from "@/lib/config";
import { publishedProduct } from "@/lib/data";
import { adminSession } from "@/lib/auth";
import { readSection } from "@/lib/site-content-data";

export const metadata: Metadata = {
  title: "Liên hệ và nhận tư vấn", description: "Gửi yêu cầu để Organic Green tư vấn sản phẩm cho trang trại.",
  alternates: { canonical: "/lien-he" },
};

export default async function Contact({ searchParams }: { searchParams: Promise<Query> }) {
  const slug = param(await searchParams, "san-pham");
  const [product, admin, hero, details] = await Promise.all([
    slug ? publishedProduct(slug) : null, adminSession(), readSection("contact-hero"), readSection("contact-details"),
  ]);
  return <ContactContent admin={Boolean(admin)} hero={hero} details={details} fromLegacy={details.revision === 0 && contactDetails().fromLegacy}>
    <section className="detail-panel" id="nhan-tu-van">
      <h2>Gửi yêu cầu tư vấn</h2>
      <ConsultForm key={product?.id || "general"} product={product ? labelFor(product) : ""} slug={product?.slug || ""}
        submission={randomUUID()} demo={localDemo()} />
    </section>
  </ContactContent>;
}
