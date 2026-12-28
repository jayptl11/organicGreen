"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  ChevronRight,
  Phone,
} from "lucide-react";
import type { SectionContent, SectionValues } from "@/lib/site-content";
import { HomeHeroSlider } from "./home-hero-slider";
import {
  HomeParallax,
  HomeReveal,
} from "./home-effects";
import { HomeConsultForm } from "./home-consult-form";
import { EditableSection } from "./site-editor";

export function HomeHeroContent({ content, children }: { content: SectionContent<"home-hero">; children: ReactNode }) {
  return (
    <EditableSection section="home-hero" content={content}>
      {(value, editing) => (
        <HomeHeroSlider
          videoUrl={value.video}
          poster={value.poster}
          button1={value.button1}
          link1={value.link1}
          button2={value.button2}
          link2={value.link2}
          editing={editing}
          consultButton={value.consultButton}
          captions={([1, 2, 3] as const).map(n => ({ name: value[`scene${n}Name`], title: value[`scene${n}Title`], accent: value[`scene${n}Accent`], line: value[`scene${n}Line`] }))}
        >{children}</HomeHeroSlider>
      )}
    </EditableSection>
  );
}

export function HomeIntroContent({ content }: { content: SectionContent<"home-intro"> }) {
  return (
    <EditableSection section="home-intro" content={content}>
      {(value) => (
        <section id="gioi-thieu-trang-chu" className="og-df-intro" aria-labelledby="home-intro-title">
          <div className="og-home-wrap og-df-intro-inner">
            <header className="intro-title">
              {value.eyebrow && <p className="og-df-intro-kicker">{value.eyebrow}</p>}
              <h2 id="home-intro-title">
                {value.title} {value.accent && <em>{value.accent}</em>}
              </h2>
            </header>
            <div className="intro-album">
              <figure><img src={value.photo2} alt={value.alt2} loading="lazy" /></figure>
              <figure><img src={value.photo1} alt={value.alt1} loading="lazy" /></figure>
              <figure><img src={value.photo3} alt={value.alt3} loading="lazy" /></figure>
            </div>
            <div className="intro-copy">
              <p>{value.description}</p>
              <Link className="og-home-text-link" href={value.link || "/gioi-thieu"}>
                {value.button || "Giới thiệu doanh nghiệp"} <ChevronRight size={17} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      )}
    </EditableSection>
  );
}

export type HomeContactChannels = {
  phone?: string;
  phoneHref?: string | null;
  zalo?: string;
  address?: string;
};

export function HomeContactContent({
  content,
  details,
  submission,
  demo,
}: {
  content: SectionContent<"home-cta">;
  details?: HomeContactChannels;
  submission: string;
  demo: boolean;
}) {
  return (
    <EditableSection section="home-cta" content={content}>
      {(value: SectionValues<"home-cta">) => (
        <HomeParallax
          id="dang-ky-tu-van"
          src="/assets/nam-thanh/6af81552f72ea248.webp"
          alt=""
          speed={0.24}
          className="og-df-booking"
          ariaLabelledBy="home-contact-title"
        >
          <div className="og-home-wrap og-df-booking-layout">
            <HomeReveal variant="fadeUp" className="og-df-booking-pitch">
              <span className="og-df-booking-accent" aria-hidden="true" />
              <h2 id="home-contact-title">{value.title}</h2>
              <p className="og-df-booking-sub">{value.description}</p>
              {details?.phoneHref && details.phone && (
                <a className="og-df-booking-hotline" href={details.phoneHref}>
                  <Phone size={17} aria-hidden="true" />
                  <span>Hotline tư vấn: <strong>{details.phone}</strong></span>
                </a>
              )}
            </HomeReveal>

            <HomeReveal variant="fadeUp" delay={80} className="og-df-booking-panel">
              <HomeConsultForm submission={submission} demo={demo} buttonLabel={value.button} />
            </HomeReveal>
          </div>
        </HomeParallax>
      )}
    </EditableSection>
  );
}
