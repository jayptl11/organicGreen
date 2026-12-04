import Link from "next/link";
import { HomeHeroMotion } from "@/components/home-hero-motion";
import { HomeJourney } from "@/components/home-journey";
import { PostPhotos } from "@/components/community-view";
import { ProductFinder } from "@/components/product-finder";
import { postExcerpt, postPath, topics, type PublicPost } from "@/lib/community";
import { communityFeed } from "@/lib/community-data";
import { localDemo } from "@/lib/config";
import { listProducts } from "@/lib/data";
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
                <figcaption>Ảnh minh họa</figcaption>
              </figure>}
          </div>
          <div>
            <p className="og-home-post-topic">{isDemoStory ? "Bài minh họa" : featured.pinned ? "Bài được ghim" : topics[featured.content.topic]}</p>
            <h3 data-home-reveal="heading"><Link href={postPath(featured.slug)}>{featured.content.title}</Link></h3>
            <p>{postExcerpt(featured.content.body)}</p>
          </div>
        </article>
        {more.length > 0 && <ul className="og-home-journal-more">
          {more.map((post) => <li key={post.id} data-home-reveal="card">
            <Link href={postPath(post.slug)}>
              {post.content.images.length > 0 && <PostPhotos id={post.id} content={post.content} cover />}
              <div><p className="og-home-post-topic">{topics[post.content.topic]}</p><h3>{post.content.title}</h3></div>
            </Link>
          </li>)}
        </ul>}
      </div>
    </div>
  </section>;
}

export default async function Home() {
  const [products, [featured, ...more]] = await Promise.all([
    listProducts(),
    communityFeed({ limit: 3 }).catch(() => []),
  ]);
  const feedFacets = products.filter(({ category }) => category === "thuc-an")
    .map(({ animal, stage, group_name, code, name, slug, image_url, images }) =>
      ({ animal, stage, group: group_name, preview: { code, name, slug, image_url, images } }));
  return <div className="og-home">
    <section className="og-home-hero" aria-labelledby="home-hero-title">
      <HomeHeroMotion />
      <div className="og-home-brand">
        <img className="og-home-company-logo" src="/assets/home/nt-vina-outro.webp" alt="NT Vina" width={280} height={170} fetchPriority="high" />
        <span className="og-home-brand-divider" aria-hidden="true" />
        <h1 id="home-hero-title" className="og-home-visually-hidden">Organic Green</h1>
        <p className="og-home-visually-hidden">Chuỗi thực phẩm sạch. Giá trị vàng cho sức khỏe.</p>
        <img className="og-home-wordmark" src="/assets/home/organic-green-outro.webp" alt="" width={1120} height={248} fetchPriority="high" />
      </div>
      <div className="og-home-hero-actions">
        <a className="button og-home-glass og-home-glass-gold" href="#chon-giai-phap">Tìm sản phẩm</a>
        <a className="button og-home-glass og-home-glass-on-photo" href="#gioi-thieu-trang-chu">Về Organic Green</a>
      </div>
      <span className="og-home-hero-note">Video quảng cáo Organic Green</span>
    </section>
    <section id="gioi-thieu-trang-chu" className="og-home-intro og-home-section" aria-labelledby="home-intro-title">
      <div className="og-home-wrap">
        <div className="og-home-intro-heading">
          <p className="og-home-eyebrow">Giá trị vàng cho sức khỏe</p>
          <h2 id="home-intro-title" data-home-reveal="heading">Nam Thành và <em>Organic Green</em></h2>
          <p className="og-home-intro-summary">Nam Thành sản xuất thức ăn cho gia súc, gia cầm và cung cấp trực tiếp cho người chăn nuôi. Organic Green phát triển chuỗi liên kết từ sản xuất thức ăn, chăn nuôi đến chế biến và phân phối thực phẩm.</p>
          <Link className="og-home-text-link" href="/gioi-thieu">Giới thiệu doanh nghiệp</Link>
        </div>
        <div className="og-home-gallery">
          <figure>
            <div data-home-reveal="photo"><img src="/assets/nha-may.webp" alt="Người lao động trong nhà máy thức ăn chăn nuôi" width={1536} height={1024} loading="lazy" /></div>
            <figcaption><strong>Sản xuất thức ăn</strong><span>Ảnh minh họa</span></figcaption>
          </figure>
          <figure>
            <div data-home-reveal="photo"><img src="/assets/trang-trai.webp" alt="Người chăn nuôi kiểm tra máng ăn tại trại heo" width={1536} height={1024} loading="lazy" /></div>
            <figcaption><strong>Người chăn nuôi</strong><span>Ảnh minh họa</span></figcaption>
          </figure>
          <figure>
            <div data-home-reveal="photo"><img src="/assets/khu-um.webp" alt="Đàn gà con bên máng ăn trong khu úm" width={1200} height={800} loading="lazy" /></div>
            <figcaption><strong>Chăn nuôi gia cầm</strong><span>Ảnh minh họa</span></figcaption>
          </figure>
          <figure className="og-home-gallery-product">
            <div data-home-reveal="photo"><img src="/assets/1101s.png" alt="Bao bì thức ăn chăn nuôi 1101S" width={1024} height={1024} loading="lazy" /></div>
            <figcaption><strong>Thức ăn cho heo tập ăn</strong><span>Mã sản phẩm 1101S</span></figcaption>
          </figure>
        </div>
        <dl className="og-home-milestones" data-home-reveal="card">
          <div><dt>2004</dt><dd>Nam Thành bắt đầu sản xuất thức ăn chăn nuôi</dd></div>
          <div><dt>2017</dt><dd>Thành lập chuỗi Organic Green</dd></div>
        </dl>
      </div>
    </section>
    <HomeJourney />
    <ProductFinder items={feedFacets} />
    {featured && <HomeJournal featured={featured} more={more} />}
    <section className="og-home-contact" aria-labelledby="home-contact-title">
      <div className="og-home-wrap">
        <div><h2 id="home-contact-title" data-home-reveal="heading">Tư vấn thức ăn chăn nuôi</h2><p>Gửi mã sản phẩm hoặc cho biết vật nuôi và giai đoạn nuôi.</p></div>
        <Link className="button og-home-glass" href="/lien-he#nhan-tu-van">Nhận tư vấn</Link>
      </div>
    </section>
  </div>;
}
