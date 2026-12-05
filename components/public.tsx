import type { ReactNode } from "react";
import { animals, labelFor, type Product } from "@/lib/catalog";
import { readSiteContact } from "@/lib/site-content-data";
import { ProductPicture } from "@/components/product-packaging";
import { MotionLink } from "./motion-link";
import { ContactLinkList } from "./contact-links";
import { Breadcrumb, FarmPhoto } from "./public-layout";

export { Breadcrumb, FarmPhoto, PublicMasthead } from "./public-layout";

export function PartnerAccessLayout({ title, description, children }: {
  title: string; description: string; children: ReactNode;
}) {
  return <div className="og-public og-partner-access">
    <div className="og-public-wrap og-public-section og-partner-access-grid">
      <FarmPhoto name="trang-trai" alt="Người chăn nuôi kiểm tra máng ăn tại trang trại" />
      <section className="detail-panel">
        <Breadcrumb items={[["/cong-dong", "Cộng đồng"], [null, title]]} />
        <h1>{title}</h1>
        <p className="dim">{description}</p>
        {children}
      </section>
    </div>
  </div>;
}

export function ProductCard({ item }: { item: Product }) {
  return <MotionLink className="product-card" href={"/san-pham/" + item.slug} lift>
    <div className="product-card-visual"><ProductPicture item={{ code: item.code, image_url: item.image_url, images: item.images }} lazy /></div>
    <div className="og-product-card-copy">
      <span className="tag">{item.code}</span><h3>{item.name}</h3>
      <p>{[item.animal && animals[item.animal], item.stage].filter(Boolean).join(" · ") || item.group_name}</p>
    </div>
  </MotionLink>;
}

export async function ContactLinks() {
  return <ContactLinkList contact={await readSiteContact()} />;
}

export function ProductConsultLink({ product }: { product: Product }) {
  const query = new URLSearchParams({ "san-pham": product.slug });
  return <MotionLink className="button" label={"Nhận tư vấn " + labelFor(product)} href={"/lien-he?" + query + "#nhan-tu-van"}>
    Nhận tư vấn
  </MotionLink>;
}
