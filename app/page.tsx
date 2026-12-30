import Link from "next/link";
import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { HomeContactContent, HomeHeroContent, HomeIntroContent } from "@/components/home-content";
import { HomeAwardsSection } from "@/components/home-awards";
import { HomeEcosystemSection } from "@/components/home-ecosystem";
import { HomeNewsSection, type HomeNewsItem } from "@/components/home-sections";
import { HomeJourney } from "@/components/home-journey";
import { ProductPicture } from "@/components/product-packaging";
import { productImages } from "@/lib/packaging";
import { SiteEditor } from "@/components/site-editor";
import about from "@/content/nam-thanh-about.json";
import { adminSession } from "@/lib/auth";
import { catalogUrl } from "@/lib/catalog";
import { communityMemberSession, communityRegistrationAvailable } from "@/lib/community-auth";
import { postImagePath, postLabel, postPath, topics } from "@/lib/community";
import { localDemo } from "@/lib/config";
import { formatArticleTitle } from "@/lib/legacy-articles";
import { readPublicCommunityJournal } from "@/lib/public-community-cache";
import { readPublicProductCards } from "@/lib/public-product-cache";
import { contactDisplay, type SectionContent } from "@/lib/site-content";
import { readSection } from "@/lib/site-content-data";
import { websiteArticlePath } from "@/lib/website-article";
import { readLatestPublishedWebsiteArticles } from "@/lib/website-article-data";
import "./home.css";
import "./journey.css";

function parseBadgeDate(iso?: string | null): { dateLabel?: string; dateTime?: string } {
  if (!iso) return {};
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return {};
  return { dateLabel: `${match[3]}/${match[2]}/${match[1]}`, dateTime: match[0] };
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
      <ProductPicture item={item} thumbnail lazy />
      <span className="harvest-label">{label}</span>
    </Link>;
  });
}

async function HomeProductSections({ journey, cards }: { journey: SectionContent<"home-journey">; cards: FeedCards }) {
  const products = await cards;
  return <HomeJourney content={journey} products={products} />;
}

async function HomeNewsFeed({ admin }: { admin: boolean }) {
  const [knowledge, market, communityPosts, member] = await Promise.all([
    readLatestPublishedWebsiteArticles("kien-thuc").catch(() => []),
    readLatestPublishedWebsiteArticles("thong-tin-thi-truong").catch(() => []),
    readPublicCommunityJournal().catch(() => []),
    !admin && communityRegistrationAvailable() ? communityMemberSession().catch(() => undefined) : undefined,
  ]);

  const articleItems: HomeNewsItem[] = [...market, ...knowledge]
    .map((article) => ({
      id: `art-${article.id}`,
      href: websiteArticlePath(article.slug),
      title: article.legacy ? formatArticleTitle(article.title) : article.title,
      image: article.image || null,
      category: article.category,
      ...parseBadgeDate(article.published_at),
    }));

  const journalItems: HomeNewsItem[] = communityPosts.map((post) => {
    const firstImage = post.content.images[0];
    const imageUrl = firstImage && firstImage !== "minh-hoa.webp" ? postImagePath(post.id, firstImage) : null;
    return {
      id: `post-${post.id}`,
      href: postPath(post.slug),
      title: postLabel(post.content),
      image: imageUrl,
      author: post.author_name, generated: post.content.ai_generated, likes: post.likes, comments: post.comments,
      topic: post.pinned ? "Bài ghim" : topics[post.content.topic],
      ...parseBadgeDate(post.published_at),
    };
  });

  return <HomeNewsSection articles={articleItems} community={journalItems} invite={member === null} />;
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
        <HomeIntroContent content={intro} />
        <Suspense fallback={<div className="og-home-wrap og-home-section dim" role="status">Đang tải sản phẩm…</div>}>
          <HomeProductSections journey={journey} cards={cards} />
        </Suspense>
        <HomeAwardsSection />
        <HomeEcosystemSection
          members={memberLines}
          opening={milestones.values.description}
          formation={milestones.values.formation}
          chain={milestones.values.chain}
        />
        <Suspense fallback={null}>
          <HomeNewsFeed admin={Boolean(admin)} />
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
