"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { contactDisplay, type SectionContent } from "@/lib/site-content";
import { ContactLinkList } from "./contact-links";
import { FarmPhoto, PublicMasthead } from "./public-layout";
import { EditableSection, SiteEditor } from "./site-editor";

export function AboutContent({ admin, hero, story, callToAction }: {
  admin: boolean;
  hero: SectionContent<"about-hero">;
  story: SectionContent<"about-story">;
  callToAction: SectionContent<"about-cta">;
}) {
  return <div className="og-public og-about">
    <SiteEditor admin={admin}>
      <EditableSection section="about-hero" content={hero}>{(value) =>
        <PublicMasthead title={<>{value.title} <em>{value.accent}</em></>} crumbs={[[null, "Giới thiệu"]]}
          description={value.description} variant="scene" photo={{ src: value.photo, alt: value.alt, caption: value.caption }}>
          <Link className="button og-home-glass og-home-glass-gold" href={value.link || "/lien-he"}>{value.button}</Link>
        </PublicMasthead>}
      </EditableSection>
      <EditableSection section="about-story" content={story}>{(value) =>
        <div className="og-public-wrap og-public-section og-about-story">
          <p>{value.description}</p>
          <p>{value.formation}</p>
          <ul>{value.members.split("\n").map((name) => name.trim()).filter(Boolean).map((name, index) => <li key={index}>{name}</li>)}</ul>
          <FarmPhoto className="og-about-illustration og-about-diagram" src={value.photo1} alt={value.alt1} caption={value.caption1} />
          <p>{value.chain}</p>
          <section aria-labelledby="og-about-mission">
            <h2 id="og-about-mission">{value.missionHeading}</h2>
            <p>{value.mission}</p>
            <p>{value.vision}</p>
            <p>{value.slogan}</p>
          </section>
          <FarmPhoto className="og-about-illustration" src={value.photo2} alt={value.alt2} caption={value.caption2} />
        </div>}
      </EditableSection>
      <EditableSection section="about-cta" content={callToAction}>{(value) =>
        <section className="og-public-ribbon">
          <div className="og-public-wrap">
            <div><h2>{value.title}</h2><p>{value.description}</p></div>
            <Link className="button" href={value.link || "/san-pham"}>{value.button}</Link>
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
          variant="scene" photo={{ src: value.photo, alt: value.alt, caption: value.caption }} />}
      </EditableSection>
      <div className="og-public-wrap og-public-section contact-layout og-contact-layout">
        <EditableSection section="contact-details" content={details}>{(value) =>
          <section className="og-contact-company">
            <h2>{value.title}</h2>
            <p>{value.company}</p>
            {value.taxCode && <p className="dim">Mã số thuế {value.taxCode}</p>}
            <p className="dim">{value.description}</p>
            <ContactLinkList contact={contactDisplay(value)} />
          </section>}
        </EditableSection>
        {children}
      </div>
    </SiteEditor>
  </div>;
}
