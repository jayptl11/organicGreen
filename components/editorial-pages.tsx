"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Building2, Compass, HeartHandshake, Sparkles } from "lucide-react";
import { contactDisplay, type SectionContent } from "@/lib/site-content";
import { ContactLinkList } from "./contact-links";
import { FarmPhoto, PublicMasthead } from "./public-layout";
import { EditableSection, SiteEditor } from "./site-editor";
import { ConsultationLink } from "./consultation-dialog";

function refineHeading(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return trimmed;
  if (trimmed === trimmed.toUpperCase() && trimmed !== trimmed.toLowerCase()) {
    const lower = trimmed.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }
  return trimmed;
}

export function AboutContent({ admin, hero, story, callToAction }: {
  admin: boolean;
  hero: SectionContent<"about-hero">;
  story: SectionContent<"about-story">;
  callToAction: SectionContent<"about-cta">;
}) {
  return <div className="og-public og-about">
    <SiteEditor admin={admin}>
      <EditableSection section="about-hero" content={hero}>{(value) =>
        <PublicMasthead title={<>{value.title}{value.accent && <> <em>{value.accent}</em></>}</>} crumbs={[[null, "Giới thiệu"]]}
          description={value.description} variant="scene" photo={{ src: value.photo, alt: value.alt }}>
          <ConsultationLink className="button gold" href={value.link || undefined}>{value.button} <ArrowRight size={17} aria-hidden="true" /></ConsultationLink>
        </PublicMasthead>}
      </EditableSection>
      <EditableSection section="about-story" content={story}>{(value) => {
        const members = value.members.split("\n").map((name) => name.trim()).filter(Boolean);
        return <div className="og-public-wrap og-public-section og-about-story">
          <div className="og-about-lead-card">
            <p className="og-about-lead">{value.description}</p>
            <p>{value.formation}</p>
            {members.length > 0 && <ol className="og-about-members">
              {members.map((name, index) => <li key={index}>
                <span className="og-about-member-num" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                <span>{name}</span>
              </li>)}
            </ol>}
          </div>

          <figure className="feature-photo og-about-illustration og-about-diagram">
            <img src={value.photo1} alt={value.alt1} loading="lazy" width={1536} height={1024} />
          </figure>

          <p className="og-about-chain-note">{value.chain}</p>

          {(value.year1 || value.year2) && <dl className="og-about-milestones">
            {value.year1 && <div><dt>{value.year1}</dt><dd>{value.milestone1}</dd></div>}
            {value.year2 && <div><dt>{value.year2}</dt><dd>{value.milestone2}</dd></div>}
          </dl>}

          <section className="og-about-mission-section" aria-labelledby="og-about-mission">
            <h2 id="og-about-mission">{refineHeading(value.missionHeading)}</h2>
            <div className="og-about-pillars">
              <article className="og-about-pillar">
                <span className="og-about-pillar-icon" aria-hidden="true"><HeartHandshake size={20} /></span>
                <p>{value.mission}</p>
              </article>
              <article className="og-about-pillar">
                <span className="og-about-pillar-icon" aria-hidden="true"><Compass size={20} /></span>
                <p>{value.vision}</p>
              </article>
              <article className="og-about-pillar og-about-slogan">
                <span className="og-about-pillar-icon" aria-hidden="true"><Sparkles size={20} /></span>
                <p>{value.slogan}</p>
              </article>
            </div>
          </section>

          <figure className="feature-photo og-about-illustration og-about-facility">
            <img src={value.photo2} alt={value.alt2} loading="lazy" width={1536} height={1024} />
            {value.alt2 && <figcaption><Building2 size={15} aria-hidden="true" /> {value.alt2}</figcaption>}
          </figure>
        </div>;
      }}
      </EditableSection>
      <EditableSection section="about-cta" content={callToAction}>{(value) =>
        <section className="og-public-ribbon">
          <div className="og-public-wrap">
            <div><h2>{value.title}</h2><p>{value.description}</p></div>
            <ConsultationLink className="button gold" href={value.link || "/san-pham"}>{value.button} <ArrowRight size={17} aria-hidden="true" /></ConsultationLink>
          </div>
        </section>}
      </EditableSection>
    </SiteEditor>
  </div>;
}

export function ContactContent({ admin, hero, details, children }: {
  admin: boolean;
  hero: SectionContent<"contact-hero">;
  details: SectionContent<"contact-details">;
  children: ReactNode;
}) {
  return <div className="og-public og-contact">
    <SiteEditor admin={admin}>
      <EditableSection section="contact-hero" content={hero}>{(value) =>
        <PublicMasthead title={<>{value.title} <em>{value.accent}</em></>} crumbs={[[null, "Liên hệ"]]}
          description="Đội ngũ kỹ thuật Organic Green sẵn sàng hỗ trợ chọn đúng dòng thức ăn theo vật nuôi và giai đoạn."
          variant="scene" photo={{ src: value.photo, alt: value.alt }} />}
      </EditableSection>
      <div className="og-public-wrap og-public-section contact-layout og-contact-layout">
        <EditableSection section="contact-details" content={details}>{(value) =>
          <section className="og-contact-company">
            <span className="og-contact-eyebrow">Thông tin trực tiếp</span>
            <h2>{value.title}</h2>
            <p className="og-contact-org">{value.company}</p>
            {value.taxCode && <p className="dim og-contact-tax">Mã số thuế: {value.taxCode}</p>}
            <p className="dim">{value.description}</p>
            <ContactLinkList contact={contactDisplay(value)} />
          </section>}
        </EditableSection>
        {children}
      </div>
    </SiteEditor>
  </div>;
}
