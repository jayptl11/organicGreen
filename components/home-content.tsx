"use client";

import Link from "next/link";
import type { SectionContent, SectionValues } from "@/lib/site-content";
import { packagingArtwork } from "@/lib/packaging";
import { HomeHeroMotion } from "./home-hero-motion";
import { HomeJourney } from "./home-journey";
import type { HomeProductPreview } from "./home-product-carousel";
import { ProductImageDisplay } from "./product-packaging";
import { EditableSection } from "./site-editor";
import { ConsultationLink } from "./consultation-dialog";

export function HomeHeroContent({ content }: { content: SectionContent<"home-hero"> }) {
  return <EditableSection section="home-hero" content={content}>{(value) =>
    <section className="og-home-hero" aria-labelledby="home-hero-title">
      <HomeHeroMotion key={value.video} videoUrl={value.video} poster={value.poster} />
      <div className="og-home-brand">
        <img className="og-home-company-logo" src="/assets/home/nt-vina-outro.webp" alt="NT Vina" width={280} height={170} fetchPriority="high" />
        <span className="og-home-brand-divider" aria-hidden="true" />
        <h1 id="home-hero-title" className="og-home-visually-hidden">Organic Green</h1>
        <p className="og-home-visually-hidden">Chuỗi thực phẩm sạch. Giá trị vàng cho sức khỏe.</p>
        <img className="og-home-wordmark" src="/assets/home/organic-green-outro.webp" alt="" width={1120} height={248} fetchPriority="high" />
      </div>
      <div className="og-home-hero-actions">
        <a className="button og-home-glass og-home-glass-gold" href={value.link1 || "#chon-giai-phap"}>{value.button1}</a>
        <a className="button og-home-glass og-home-glass-on-photo" href={value.link2 || "#gioi-thieu-trang-chu"}>{value.button2}</a>
      </div>
    </section>}
  </EditableSection>;
}

export function HomeIntroContent({ content, milestones }: { content: SectionContent<"home-intro">; milestones: SectionContent<"about-story"> }) {
  const { year1, year2, milestone1, milestone2 } = milestones.values;
  return <EditableSection section="home-intro" content={content}>{(value) =>
    <section id="gioi-thieu-trang-chu" className="og-home-intro og-home-section" aria-labelledby="home-intro-title">
      <div className="og-home-wrap">
        <div className="og-home-intro-heading">
          {value.eyebrow && <p className="og-home-eyebrow">{value.eyebrow}</p>}
          <h2 id="home-intro-title" data-home-reveal="heading">{value.title} <em>{value.accent}</em></h2>
          <p className="og-home-intro-summary">{value.description}</p>
          <Link className="og-home-text-link" href={value.link || "/gioi-thieu"}>{value.button}</Link>
        </div>
        <div className="og-home-gallery">
          {([1, 2, 3, 4] as const).map((number) => <figure key={number} className={number === 4 ? "og-home-gallery-product" : undefined}>
            <div data-home-reveal="photo">{number === 4 && packagingArtwork(value.photo4) ?
              <ProductImageDisplay image={{ url: value.photo4, view: "front", crop: "front" }} code="1101S" lazy /> :
              <img src={value[`photo${number}`]} alt={value[`alt${number}`]}
                width={number === 4 ? 1024 : 1536} height={1024} loading="lazy" />}</div>
          </figure>)}
        </div>
        <dl className="og-home-milestones" data-home-reveal="card">
          <div><dt>{year1}</dt><dd>{milestone1}</dd></div>
          <div><dt>{year2}</dt><dd>{milestones.revision ? milestone2 : "Thành lập chuỗi Organic Green"}</dd></div>
        </dl>
      </div>
    </section>}
  </EditableSection>;
}

export function HomeJourneyContent({ content, products }: { content: SectionContent<"home-journey">; products: HomeProductPreview[] }) {
  return <EditableSection section="home-journey" content={content}>{(value, editing) =>
    <HomeJourney title={value.title} editing={editing} products={products} chapters={([1, 2, 3] as const).map((number) => ({
      title: value[`title${number}`], copy: value[`description${number}`], photo: value[`photo${number}`], alt: value[`alt${number}`],
    }))} />}
  </EditableSection>;
}

export function HomeContactContent({ content }: { content: SectionContent<"home-cta"> }) {
  return <EditableSection section="home-cta" content={content}>{(value: SectionValues<"home-cta">) =>
    <section className="og-home-contact" aria-labelledby="home-contact-title">
      <div className="og-home-wrap og-home-contact-inner">
        <div>
          <p className="og-home-contact-kicker">Đồng hành cùng trang trại</p>
          <h2 id="home-contact-title" data-home-reveal="heading">{value.title}</h2>
          <p>{value.description}</p>
        </div>
        <ConsultationLink className="button gold og-home-contact-btn" href={value.link || undefined}>{value.button} <span aria-hidden="true">→</span></ConsultationLink>
      </div>
    </section>}
  </EditableSection>;
}
