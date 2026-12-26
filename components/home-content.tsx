"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  ChevronRight,
  Compass,
  Handshake,
  Leaf,
  MapPin,
  Phone,
  Users,
  Wheat,
} from "lucide-react";
import type { SectionContent, SectionValues } from "@/lib/site-content";
import { HomeHeroSlider } from "./home-hero-slider";
import {
  HomeCurveDivider,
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
        >{children}</HomeHeroSlider>
      )}
    </EditableSection>
  );
}

const quickUtilities = [
  {
    href: "#chon-giai-phap",
    label: "Tra cứu thức ăn",
    note: "Chọn nhanh theo vật nuôi & giai đoạn",
    icon: Compass,
  },
  {
    href: "/lien-he",
    label: "Chỉ đường tới nhà máy",
    note: "CCN Quất Động, Thượng Phúc, Hà Nội",
    icon: MapPin,
  },
  {
    href: "/cong-dong",
    label: "Cộng đồng trang trại",
    note: "Kết nối & chia sẻ kinh nghiệm thực tế",
    icon: Users,
  },
] as const;

export function HomeIntroContent({
  content,
  milestones,
}: {
  content: SectionContent<"home-intro">;
  milestones: SectionContent<"about-story">;
}) {
  const { year1, year2, milestone1, milestone2 } = milestones.values;
  return (
    <EditableSection section="home-intro" content={content}>
      {(value) => (
        <section id="gioi-thieu-trang-chu" className="og-df-intro" aria-labelledby="home-intro-title">
          <div className="og-home-wrap og-df-intro-inner">
            <header className="intro-title">
              {value.eyebrow && <p className="og-df-intro-kicker">{value.eyebrow}</p>}
              <h2 id="home-intro-title">
                {value.accent === "Organic Green" ? value.title.replace(/\s+và$/i, "") : <>{value.title} <em>{value.accent}</em></>}
              </h2>
            </header>
            <div className="intro-album">
              <figure><img src={value.photo2} alt={value.alt2} loading="lazy" /></figure>
              <figure><img src={value.photo1} alt={value.alt1} loading="lazy" /></figure>
              <figure><img src={value.photo3} alt={value.alt3} loading="lazy" /></figure>
            </div>
            <div className="intro-history">
              <div className="intro-copy">
                <p>{value.description}</p>
                <Link className="og-home-text-link" href={value.link || "/gioi-thieu"}>
                  {value.button || "Giới thiệu doanh nghiệp"} <ChevronRight size={17} aria-hidden="true" />
                </Link>
              </div>
              <dl className="intro-years">
                <div><dt>{year1}</dt><dd>{milestone1}</dd></div>
                <div><dt>{year2}</dt><dd>{milestone2.replace(/chuỗi Organic Green/i, "chuỗi thực phẩm sạch")}</dd></div>
              </dl>
            </div>

            <div className="og-df-quick-grid">
              {quickUtilities.map((item, index) => {
                const Icon = item.icon;
                return (
                  <HomeReveal key={item.href} variant="bounce" delay={index * 110}>
                    <Link className="og-df-quick-card" href={item.href}>
                      <span className="og-df-quick-icon" aria-hidden="true">
                        <Icon size={26} strokeWidth={2} />
                      </span>
                      <h3>{item.label}</h3>
                      <p>{item.note}</p>
                    </Link>
                  </HomeReveal>
                );
              })}
            </div>
          </div>
          <HomeCurveDivider />
        </section>
      )}
    </EditableSection>
  );
}

type JourneySlide = {
  title: string;
  copy: string;
  photo?: string;
  alt?: string;
  icon?: typeof Leaf;
  href: string;
};

export function HomeJourneyContent({
  content,
}: {
  content: SectionContent<"home-journey">;
}) {
  const [active, setActive] = useState(0);
  return (
    <EditableSection section="home-journey" content={content}>
      {(value) => {
        const slides: JourneySlide[] = [
          {
            title: value.title1,
            copy: value.description1,
            photo: value.photo1,
            alt: value.alt1,
            href: "/gioi-thieu",
          },
          {
            title: value.title2,
            copy: value.description2.replace("Trong chuỗi Organic Green,", "Trong chuỗi liên kết,"),
            photo: value.photo2,
            alt: value.alt2,
            href: "/cong-dong",
          },
          {
            title: value.title3,
            copy: value.description3,
            photo: value.photo3,
            alt: value.alt3,
            href: "/san-pham?danhmuc=thuc-an",
          },
          {
            title: "Chế biến thực phẩm",
            copy: "Winfood được giới thiệu là đơn vị phụ trách chế biến thực phẩm trong chuỗi liên kết.",
            icon: Wheat,
            href: "/gioi-thieu",
          },
          {
            title: "Men vi sinh Green Life BIO",
            copy: "Green Life BIO được giới thiệu là đơn vị về men vi sinh trong chuỗi liên kết.",
            icon: Leaf,
            href: "/gioi-thieu",
          },
          {
            title: "Tư vấn thức ăn chăn nuôi",
            copy: "Gửi mã sản phẩm hoặc cho biết vật nuôi và giai đoạn nuôi để được tư vấn.",
            icon: Handshake,
            href: "#dang-ky-tu-van",
          },
        ];

        const selected = slides[active];
        return (
          <section id="hanh-trinh" className="og-home-section farm-route" aria-labelledby="home-journey-title">
            <div className="og-home-wrap route-layout">
              <div className="route-stage">
                <div className="route-picture" key={active}>
                  {selected.icon ? <div className="journey-emblem"><selected.icon size={94} strokeWidth={1.1} /></div>
                    : <img src={selected.photo} alt={selected.alt || selected.title} loading="lazy" />}
                </div>
                <div className="route-detail" id="route-detail" aria-live="polite">
                  <p key={active}>{selected.copy}</p>
                  <Link
                    href={selected.href}
                    aria-label={`Xem thêm về ${selected.title}`}
                    data-tooltip="Xem chi tiết"
                  >
                    <ChevronRight size={24} aria-hidden="true" />
                  </Link>
                </div>
              </div>
              <div className="route-chapters">
                <h2 id="home-journey-title">{value.title}</h2>
                <p>Chuỗi liên kết các khâu sản xuất thức ăn, chăn nuôi, chế biến và phân phối.</p>
                {slides.map((slide, index) => (
                  <button type="button" key={index} aria-pressed={index === active}
                    aria-controls="route-detail" onClick={() => setActive(index)}>
                    <span>{String(index+1).padStart(2, "0")}</span>
                    {slide.title}
                    <ChevronRight size={19} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </section>
        );
      }}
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
          src="/assets/trang-trai.webp"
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
