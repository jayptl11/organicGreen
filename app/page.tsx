import Link from "next/link";
import { HomeContactContent, HomeHeroContent, HomeIntroContent, HomeJourneyContent } from "@/components/home-content";
import { PostPhotos } from "@/components/community-view";
import { HomeProductCarousel } from "@/components/home-product-carousel";
import { ProductFinder } from "@/components/product-finder";
import { SiteEditor } from "@/components/site-editor";
import { adminSession } from "@/lib/auth";
import { postExcerpt, postLabel, postPath, topics, type PublicPost } from "@/lib/community";
import { communityFeed } from "@/lib/community-data";
import { localDemo } from "@/lib/config";
import { listProducts } from "@/lib/data";
import { readSection } from "@/lib/site-content-data";
import "./home.css";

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

export default async function Home() {
  const [products, [featured, ...more], admin, hero, intro, journey, contact, milestones] = await Promise.all([
    listProducts(),
    communityFeed({ limit: 3 }).catch(() => []),
    adminSession(), readSection("home-hero"), readSection("home-intro"), readSection("home-journey"),
    readSection("home-cta"), readSection("about-story"),
  ]);
  const feedFacets = products.filter(({ category }) => category === "thuc-an")
    .map(({ animal, stage, group_name, code, name, slug, image_url, images }) =>
      ({ animal, stage, group: group_name, preview: { code, name, slug, image_url, images, group_name } }));
  const feedProducts = feedFacets.map(({ preview }) => preview);
  return <div className="og-home">
    <SiteEditor admin={Boolean(admin)}>
      <HomeHeroContent content={hero} />
      <HomeIntroContent content={intro} milestones={milestones} />
      <HomeJourneyContent content={journey} products={feedProducts} />
      <HomeProductCarousel products={feedProducts} />
      <ProductFinder items={feedFacets} />
      {featured && <HomeJournal featured={featured} more={more} />}
      <HomeContactContent content={contact} />
    </SiteEditor>
  </div>;
}
