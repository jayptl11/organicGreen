"use client";

import Link from "next/link";
import { Building2, ChevronRight } from "lucide-react";
import { HomeDivider, HomeParallax, HomeReveal } from "./home-effects";
import { ConsultationLink } from "./consultation-dialog";
import { articleCategoryUrl } from "@/lib/article-categories";

export type HomeNewsItem = {
  id: string;
  href: string;
  title: string;
  excerpt?: string;
  image?: string | null;
  categoryLabel: string;
  dateLabel?: string;
  dateTime?: string;
};

export function HomeParallaxBanner() {
  return (
    <HomeParallax
      src="/assets/home/toan-canh.webp"
      alt=""
      speed={0.28}
      className="og-df-mid-banner"
      ariaLabelledBy="home-mid-banner-title"
    >
      <div className="og-home-wrap og-df-mid-banner-inner">
        <HomeReveal variant="fadeUp">
          <p className="og-df-mid-kicker">Nam Thành</p>
          <h2 id="home-mid-banner-title">20+ năm đồng hành cùng nhà nông</h2>
          <p className="og-df-mid-sub">
            Nam Thành bắt đầu sản xuất thức ăn chăn nuôi từ năm 2004.
          </p>
          <ConsultationLink className="button og-df-pill og-df-pill-primary og-df-reveal-icon">
            <span>Nhận tư vấn thức ăn</span>
            <ChevronRight size={18} className="og-df-btn-icon" aria-hidden="true" />
          </ConsultationLink>
        </HomeReveal>
      </div>
    </HomeParallax>
  );
}

export function HomeNewsSection({ items }: { items: HomeNewsItem[] }) {
  if (!items.length) return null;

  return (
    <section className="og-df-news og-home-section" aria-labelledby="home-news-title">
      <div className="og-home-wrap">
        <HomeReveal variant="fadeUp" className="og-df-section-head">
          <h2 id="home-news-title">Thông tin thị trường và kiến thức chăn nuôi</h2>
          <HomeDivider />
          <p>Cập nhật kỹ thuật nuôi, thông tin thị trường và chia sẻ thực tế từ cộng đồng trang trại.</p>
        </HomeReveal>

        <div className="farm-journal">
          {items.map((item, index) => (
            <article key={item.id}>
              <Link href={item.href}>
                <figure>
                  <img src={item.image || "/assets/home/toan-canh.webp"} alt="" loading="lazy" />
                </figure>
                <div>
                  <div className="journal-meta">
                    {item.categoryLabel}
                    {item.dateLabel && <time dateTime={item.dateTime}>{item.dateLabel}</time>}
                  </div>
                  <h3>{item.title}</h3>
                  {index === 0 && item.excerpt && <p>{item.excerpt}</p>}
                </div>
              </Link>
            </article>
          ))}
        </div>

        <HomeReveal variant="fadeUp" className="og-df-section-cta home-news-links">
          <Link className="button og-df-pill og-df-pill-primary" href={articleCategoryUrl("thong-tin-thi-truong")}>
            Xem tin thị trường <ChevronRight size={18} aria-hidden="true" />
          </Link>
          <Link className="button og-df-pill outline" href={articleCategoryUrl("kien-thuc")}>Xem kiến thức chăn nuôi</Link>
          <Link className="button og-df-pill outline" href="/cong-dong">Xem Cộng đồng</Link>
        </HomeReveal>
      </div>
    </section>
  );
}

export function HomeEcosystemMarquee({ members }: { members: string[] }) {
  const repeated = [...members, ...members];
  return (
    <section className="og-df-ecosystem og-home-section" aria-labelledby="home-ecosystem-title">
      <div className="og-home-wrap">
        <HomeReveal variant="fadeUp" className="og-df-section-head">
          <h2 id="home-ecosystem-title">Các đơn vị thành viên</h2>
          <HomeDivider />
          <p>Các đơn vị được giới thiệu trong mô hình chuỗi liên kết.</p>
        </HomeReveal>
      </div>
      <div className="og-df-marquee" aria-label="Các đơn vị thành viên">
        <div className="og-df-marquee-track">
          {repeated.map((name, index) => (
            <div className="og-df-marquee-card" key={`${index}-${name}`} aria-hidden={index >= members.length}>
              <span className="og-df-marquee-badge" aria-hidden="true">
                <Building2 size={20} strokeWidth={1.9} />
              </span>
              <span className="og-df-marquee-name">{name}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
