import Link from "next/link";
import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { HomeContactContent, HomeHeroContent, HomeIntroContent, HomeJourneyContent } from "@/components/home-content";
import { HomeAwardsSection } from "@/components/home-awards";
import { HomeEcosystemMarquee, HomeNewsSection, type HomeNewsItem } from "@/components/home-sections";
import { HomeParallaxBanner } from "@/components/home-sections";
import { HomeReveal } from "@/components/home-effects";
import { ProductFinder } from "@/components/product-finder";
import { ProductPicture } from "@/components/product-packaging";
import { productImages } from "@/lib/packaging";
import { SiteEditor } from "@/components/site-editor";
import about from "@/content/nam-thanh-about.json";
import { adminSession } from "@/lib/auth";
import { catalogUrl } from "@/lib/catalog";
import { communityMemberSession, communityRegistrationAvailable } from "@/lib/community-auth";
import { postExcerpt, postImagePath, postLabel, postPath, topics } from "@/lib/community";
import { localDemo } from "@/lib/config";
import { formatArticleTitle } from "@/lib/legacy-articles";
import { readPublicCommunityJournal } from "@/lib/public-community-cache";
import { readPublicProductCards } from "@/lib/public-product-cache";
import { contactDisplay, type SectionContent } from "@/lib/site-content";
import { readSection } from "@/lib/site-content-data";
import { websiteArticlePath, websiteCategories } from "@/lib/website-article";
import { readPublishedWebsiteArticles } from "@/lib/website-article-data";
import "./home.css";

function parseBadgeDate(iso?: string | null): { day?: string; month?: string } {
  if (!iso) return {};
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return {};
  return { day: match[3], month: `Th${Number(match[2])}` };
}

function HomePartnerInvitation() {
  return (
    <section id="tro-thanh-doi-tac" className="og-home-partner og-home-section" aria-labelledby="home-partner-title">
      <div className="og-home-wrap">
        <HomeReveal variant="fadeUp" className="og-home-partner-panel">
          <div className="og-home-partner-copy">
            <h2 id="home-partner-title">
              Hợp tác cùng <em>Nam Thành</em>
            </h2>
            <p>
              Bạn đang tìm thức ăn phù hợp cho đàn nuôi hay muốn kết nối với những người cùng nghề? Cùng trao đổi về nhu cầu tại trại và chia sẻ kinh nghiệm chăn nuôi.
            </p>
            <div className="og-home-partner-actions">
              <Link className="button og-df-pill og-df-pill-primary" href="/cong-dong/dang-ky">
                Đăng ký Cộng đồng <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link className="og-home-text-link" href="/cong-dong">
                Khám phá Cộng đồng
              </Link>
            </div>
          </div>
          <figure className="og-home-partner-photo">
            <img
              src="/assets/nam-thanh/381d5867b857241e.webp"
              alt="Nhóm khách tham quan chụp ảnh cùng đại diện Nam Thành Feed"
              width={768}
              height={533}
              loading="lazy"
            />
            <figcaption>Đoàn chủ trang trại Vĩnh Phúc và Tuyên Quang đến thăm Nam Thành Feed.</figcaption>
          </figure>
        </HomeReveal>
      </div>
    </section>
  );
}

type FeedCards = ReturnType<typeof readPublicProductCards>;

const showcase = [
  { animal: "ga", code: "WIN54", label: "Gà" },
  { animal: "heo", code: "1101S", label: "Lợn" },
  { animal: "ngan-vit", code: "WIN74S", label: "Vịt" },
];

async function HarvestPack({ cards }: { cards: FeedCards }) {
  const products = await cards;
  return showcase.map(({ animal, code, label }) => {
    const available = products.filter(p => p.animal === animal && productImages(p).length);
    const item = available.find(p => p.code === code) ?? available[0];
    if (!item) return null;
    return <Link key={animal} href={catalogUrl({ danhmuc: "thuc-an", vatnuoi: animal })} data-animal={animal}
      aria-label={`Xem thức ăn cho ${label.toLocaleLowerCase("vi")}`}>
      <ProductPicture item={item} thumbnail />
      <span className="harvest-label">{label}</span>
    </Link>;
  });
}

async function HomeProductSections({ journey, cards }: { journey: SectionContent<"home-journey">; cards: FeedCards }) {
  const products = await cards;
  return (
    <>
      <ProductFinder items={products} />
      <HomeParallaxBanner />
      <HomeJourneyContent content={journey} />
    </>
  );
}

async function HomeNewsFeed() {
  const [knowledge, market, communityPosts] = await Promise.all([
    readPublishedWebsiteArticles("kien-thuc", 1).catch(() => ({ rows: [], count: 0 })),
    readPublishedWebsiteArticles("thong-tin-thi-truong", 1).catch(() => ({ rows: [], count: 0 })),
    readPublicCommunityJournal().catch(() => []),
  ]);

  const articleItems: HomeNewsItem[] = [...knowledge.rows, ...market.rows]
    .sort((a, b) => (b.published_at || "").localeCompare(a.published_at || ""))
    .slice(0, 6)
    .map((article) => ({
      id: `art-${article.id}`,
      href: websiteArticlePath(article.slug),
      title: article.legacy ? formatArticleTitle(article.title) : article.title,
      excerpt: article.excerpt || undefined,
      image: article.image || null,
      categoryLabel: websiteCategories[article.category],
      ...parseBadgeDate(article.published_at),
    }));

  const journalItems: HomeNewsItem[] = communityPosts.slice(0, 2).map((post) => {
    const firstImage = post.content.images[0];
    const imageUrl =
      firstImage === "minh-hoa.webp"
        ? "/assets/khu-um.webp"
        : firstImage
          ? postImagePath(post.id, firstImage)
          : "/assets/trang-trai.webp";
    return {
      id: `post-${post.id}`,
      href: postPath(post.slug),
      title: postLabel(post.content),
      excerpt: post.content.body ? postExcerpt(post.content.body) : undefined,
      image: imageUrl,
      categoryLabel: post.pinned ? "Nhật ký nổi bật" : topics[post.content.topic],
      ...parseBadgeDate(post.published_at),
    };
  });

  const combinedNews = [...articleItems.slice(0, 5), ...journalItems].slice(0, 6);

  return <HomeNewsSection items={combinedNews} />;
}

async function HomePartnerSection() {
  const partner = communityRegistrationAvailable() ? await communityMemberSession().catch(() => undefined) : undefined;
  return partner === null ? <HomePartnerInvitation /> : null;
}

export default async function Home() {
  const cards = readPublicProductCards("thuc-an");
  const [admin, hero, intro, journey, contact, contactDetails, milestones] = await Promise.all([
    adminSession(),
    readSection("home-hero"),
    readSection("home-intro"),
    readSection("home-journey"),
    readSection("home-cta"),
    readSection("contact-details"),
    readSection("about-story"),
  ]);
  const channels = contactDisplay(contactDetails.values);
  const memberLines = milestones.values.members
    ? milestones.values.members
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
    : about.members;

  return (
    <div className="og-home">
      <SiteEditor admin={Boolean(admin)}>
        <HomeHeroContent content={hero}>
          <Suspense fallback={null}><HarvestPack cards={cards} /></Suspense>
        </HomeHeroContent>
        <HomeIntroContent content={intro} milestones={milestones} />
        <Suspense fallback={<div className="og-home-wrap og-home-section dim" role="status">Đang tải sản phẩm…</div>}>
          <HomeProductSections journey={journey} cards={cards} />
        </Suspense>
        <HomeAwardsSection />
        <HomeEcosystemMarquee members={memberLines} />
        {!admin && (
          <Suspense fallback={null}>
            <HomePartnerSection />
          </Suspense>
        )}
        <Suspense fallback={null}>
          <HomeNewsFeed />
        </Suspense>
        <HomeContactContent
          content={contact}
          details={{
            phone: channels.footerPhone,
            phoneHref: channels.footerPhoneHref,
            zalo: channels.zalo,
            address: channels.address,
          }}
          submission={randomUUID()}
          demo={localDemo()}
        />
      </SiteEditor>
    </div>
  );
}
