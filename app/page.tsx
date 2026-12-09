import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { HomeContactContent, HomeHeroContent, HomeIntroContent, HomeJourneyContent } from "@/components/home-content";
import { PostPhotos } from "@/components/community-view";
import { HomeProductCarousel } from "@/components/home-product-carousel";
import { ProductFinder } from "@/components/product-finder";
import { SiteEditor } from "@/components/site-editor";
import { adminSession } from "@/lib/auth";
import { partnerSession } from "@/lib/community-auth";
import { postExcerpt, postLabel, postPath, topics, type PublicPost } from "@/lib/community";
import { localDemo } from "@/lib/config";
import { partnerRegistrationAvailable } from "@/lib/partner-applications";
import { readPublicProductCards } from "@/lib/public-product-cache";
import { readPublicCommunityJournal } from "@/lib/public-community-cache";
import type { SectionContent } from "@/lib/site-content";
import { readSection } from "@/lib/site-content-data";
import "./home.css";

function HomePartnerInvitation() {
  return <section id="tro-thanh-doi-tac" className="og-home-partner og-home-section" aria-labelledby="home-partner-title">
    <div className="og-home-wrap og-home-partner-panel">
      <div className="og-home-partner-copy">
        <h2 id="home-partner-title" data-home-reveal="heading">Hợp tác cùng <em>Organic Green</em></h2>
        <p>Bạn đang tìm thức ăn phù hợp cho đàn nuôi hay muốn kết nối với những người cùng nghề? Hãy cùng Organic Green trao đổi về nhu cầu tại trại và chia sẻ kinh nghiệm chăn nuôi.</p>
        <div className="og-home-partner-actions">
          <Link className="button og-home-glass og-home-glass-gold" href="/cong-dong/dang-ky">
            Đăng ký làm đối tác <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link className="og-home-text-link" href="/cong-dong">Khám phá Cộng đồng</Link>
        </div>
      </div>
      <figure className="og-home-partner-photo" data-home-reveal="photo">
        <img src="/assets/nam-thanh/381d5867b857241e.webp" alt="Nhóm khách tham quan chụp ảnh cùng đại diện Nam Thành Feed"
          width={768} height={533} loading="lazy" />
        <figcaption>Đoàn chủ trang trại Vĩnh Phúc và Tuyên Quang đến thăm Nam Thành Feed.</figcaption>
      </figure>
    </div>
  </section>;
}

function HomeJournal({ featured, more }: { featured: PublicPost; more: PublicPost[] }) {
  const isDemoStory = localDemo() && featured.content.images.includes("minh-hoa.webp");
  return <section className="og-home-journal og-home-section" aria-labelledby="home-journal-title">
    <div className="og-home-wrap">
      <div className="og-home-section-head">
        <h2 id="home-journal-title" data-home-reveal="heading">Nhật ký trang trại</h2>
        <Link className="og-home-text-link" href="/cong-dong">Vào cộng đồng</Link>
      </div>
      <div className={"og-home-journal-grid" + (more.length ? " og-home-journal-with-more" : "")}>
        <article className="og-home-journal-lead">
          <div data-home-reveal="photo">
            {featured.content.images.length ? <PostPhotos id={featured.id} content={featured.content} cover /> :
              <figure className="og-home-journal-fallback">
                <img src="/assets/trang-trai.webp" alt="Người chăn nuôi tại trang trại" width={1536} height={1024} loading="lazy" />
              </figure>}
          </div>
          <div>
            <p className="og-home-post-topic">{isDemoStory ? "Bài minh họa" : featured.pinned ? "Bài được ghim" : topics[featured.content.topic]}</p>
            <h3 data-home-reveal="heading"><Link href={postPath(featured.slug)}>{postLabel(featured.content)}</Link></h3>
            {featured.content.body && <p>{postExcerpt(featured.content.body)}</p>}
          </div>
        </article>
        {more.length > 0 && <ul className="og-home-journal-more">
          {more.map((post) => <li key={post.id} data-home-reveal="card">
            <Link href={postPath(post.slug)}>
              {post.content.images.length > 0 && <PostPhotos id={post.id} content={post.content} cover />}
              <div><p className="og-home-post-topic">{topics[post.content.topic]}</p><h3>{postLabel(post.content)}</h3></div>
            </Link>
          </li>)}
        </ul>}
      </div>
    </div>
  </section>;
}

async function HomeProductSections({ journey }: { journey: SectionContent<"home-journey"> }) {
  const products = await readPublicProductCards();
  const feedFacets = products.filter(({ category }) => category === "thuc-an")
    .map(({ animal, stage, group_name, code, name, slug, image_url, images }) =>
      ({ animal, stage, group: group_name, preview: { code, name, slug, image_url, images, group_name } }));
  const feedProducts = feedFacets.map(({ preview }) => preview);
  return <>
    <HomeJourneyContent content={journey} products={feedProducts} />
    <HomeProductCarousel products={feedProducts} />
    <ProductFinder items={feedFacets} />
  </>;
}

async function HomeCommunitySections({ admin }: { admin: boolean }) {
  const [[featured, ...more], partner] = await Promise.all([
    readPublicCommunityJournal().catch(() => []),
    !admin && partnerRegistrationAvailable() ? partnerSession().catch(() => undefined) : undefined,
  ]);
  return <>
    {!admin && partner === null && <HomePartnerInvitation />}
    {featured && <HomeJournal featured={featured} more={more} />}
  </>;
}

export default async function Home() {
  const [admin, hero, intro, journey, contact, milestones] = await Promise.all([
    adminSession(), readSection("home-hero"), readSection("home-intro"), readSection("home-journey"),
    readSection("home-cta"), readSection("about-story"),
  ]);
  return <div className="og-home">
    <SiteEditor admin={Boolean(admin)}>
      <HomeHeroContent content={hero} />
      <HomeIntroContent content={intro} milestones={milestones} />
      <Suspense fallback={<div className="og-home-wrap og-home-section dim" role="status">Đang tải sản phẩm…</div>}>
        <HomeProductSections journey={journey} />
      </Suspense>
      <Suspense fallback={null}><HomeCommunitySections admin={Boolean(admin)} /></Suspense>
      <HomeContactContent content={contact} />
    </SiteEditor>
  </div>;
}
