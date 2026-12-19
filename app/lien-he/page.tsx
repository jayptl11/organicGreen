import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { ContactContent } from "@/components/editorial-pages";
import { ConsultForm } from "@/components/consult-form";
import { labelFor, param, type Query } from "@/lib/catalog";
import { localDemo } from "@/lib/config";
import { publishedProduct } from "@/lib/data";
import { adminSession } from "@/lib/auth";
import { communityMemberSession } from "@/lib/community-auth";
import { readSection } from "@/lib/site-content-data";

export const metadata: Metadata = {
  title: "Liên hệ và nhận tư vấn", description: "Gửi yêu cầu để Organic Green tư vấn sản phẩm cho trang trại.",
  alternates: { canonical: "/lien-he" },
};

export default async function Contact({ searchParams }: { searchParams: Promise<Query> }) {
  const slug = param(await searchParams, "san-pham");
  const [product, admin, hero, details, member] = await Promise.all([
    slug ? publishedProduct(slug) : null, adminSession(), readSection("contact-hero"), readSection("contact-details"), communityMemberSession().catch(() => null),
  ]);
  return <ContactContent admin={Boolean(admin)} hero={hero} details={details}>
    <section className="detail-panel" id="nhan-tu-van">
      <h2>Gửi yêu cầu tư vấn</h2>
      <ConsultForm key={product?.id || "general"} product={product ? labelFor(product) : ""} slug={product?.slug || ""}
        submission={randomUUID()} demo={localDemo()} initialName={member?.fullName} initialPhone={member?.phone} />
    </section>
  </ContactContent>;
}
