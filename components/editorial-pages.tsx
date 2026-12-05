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
        <section className="og-public-wrap og-public-section og-about-story" aria-labelledby="og-about-story">
          <div className="og-about-story-copy">
            <h2 id="og-about-story">{value.title} <em>{value.accent}</em></h2>
            <p className="about-profile-copy">{value.description}</p>
            <dl className="og-about-milestones">
              <div><dt>{value.year1}</dt><dd>{value.milestone1}</dd></div>
              <div><dt>{value.year2}</dt><dd>{value.milestone2}</dd></div>
            </dl>
            {value.source && <p className="og-public-source"><a href={value.source} rel="noopener" target="_blank">Hồ sơ giới thiệu của Nam Thành Feed</a></p>}
          </div>
          <div className="og-about-photos">
            <FarmPhoto src={value.photo1} alt={value.alt1} caption={value.caption1} />
            <FarmPhoto src={value.photo2} alt={value.alt2} caption={value.caption2} />
          </div>
        </section>}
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

export function ContactContent({ admin, hero, details, fromLegacy, children }: {
  admin: boolean;
  hero: SectionContent<"contact-hero">;
  details: SectionContent<"contact-details">;
  fromLegacy: boolean;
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
            <ContactLinkList contact={contactDisplay(value, fromLegacy)} />
          </section>}
        </EditableSection>
        {children}
      </div>
    </SiteEditor>
  </div>;
}
