import "./home-journal.css";
import Link from "next/link";
import { ArrowUpRight, ArrowRight, Heart, MessageCircle, MessagesSquare } from "lucide-react";
import { HomeReveal } from "./home-effects";
import { articleCategoryUrl } from "@/lib/article-categories";

export type HomeNewsItem = {
  id: string;
  href: string;
  title: string;
  category?: string;
  image?: string | null;
  topic?: string;
  author?: string;
  generated?: boolean;
  likes?: number;
  comments?: number;
  dateLabel?: string;
  dateTime?: string;
};

function uniquePosts(posts: HomeNewsItem[]) {
  const seen = new Set<string>();
  return posts
    .filter((post) => {
      const key = post.title
        .normalize("NFC")
        .toLocaleLowerCase("vi")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 4);
}

function DateLabel({ post }: { post: HomeNewsItem }) {
  return post.dateLabel && !post.title.includes(post.dateLabel) ? (
    <time dateTime={post.dateTime}>{post.dateLabel}</time>
  ) : null;
}

function Heading({ title, href }: { title: string; href: string }) {
  return (
    <header className="journal-heading">
      <h2>{title}</h2>
      <Link href={href} aria-label={"Xem thêm " + title}>
        Xem thêm <ArrowRight size={18} aria-hidden />
      </Link>
    </header>
  );
}

export function HomeNewsSection({
  articles,
  community,
  invite,
}: {
  articles: HomeNewsItem[];
  community: HomeNewsItem[];
  invite: boolean;
}) {
  const [latest, ...market] = uniquePosts(articles.filter((p) => p.category === "thong-tin-thi-truong"));
  const knowledge = uniquePosts(articles.filter((p) => p.category === "kien-thuc")).slice(0, 3);
  const posts = uniquePosts(community).slice(0, 3);

  return (
    <div className="farm-journal">
      {latest && (
        <section className="journal-market og-home-section">
          <div className="og-home-wrap">
            <Heading title="Thông tin thị trường" href={articleCategoryUrl("thong-tin-thi-truong")} />
            <HomeReveal className="market-spread">
              <Link href={latest.href} className="market-cover" prefetch={false}>
                <img src={latest.image || "/assets/home/toan-canh.webp"} alt="" loading="lazy" />
                <div>
                  <span>Mới nhất</span>
                  <DateLabel post={latest} />
                  <h3>{latest.title}</h3>
                </div>
                <ArrowUpRight aria-hidden />
              </Link>
              {!!market.length && (
                <div className="market-list">
                  {market.map((item) => (
                    <Link href={item.href} key={item.id} prefetch={false}>
                      {item.image && <img loading="lazy" src={item.image} alt="" />}
                      <div>
                        <DateLabel post={item} />
                        <h3>{item.title}</h3>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </HomeReveal>
          </div>
        </section>
      )}
      {!!knowledge.length && (
        <section className="journal-knowledge og-home-section">
          <div className="og-home-wrap">
            <Heading title="Kiến thức chăn nuôi" href={articleCategoryUrl("kien-thuc")} />
            <div className="knowledge-grid">
              {knowledge.map((item, i) => (
                <HomeReveal key={item.id} delay={i * 0.08}>
                  <Link href={item.href} prefetch={false}>
                    <figure>
                      <img src={item.image || "/assets/home/toan-canh.webp"} loading="lazy" alt="" />
                      <ArrowUpRight aria-hidden />
                    </figure>
                    <div>
                      <DateLabel post={item} />
                      <h3>{item.title}</h3>
                    </div>
                  </Link>
                </HomeReveal>
              ))}
            </div>
          </div>
        </section>
      )}
      {(!!posts.length || invite) && (
        <section className="journal-community og-home-section">
          <div className="og-home-wrap">
            <HomeReveal className="journal-welcome">
              <MessagesSquare size={34} strokeWidth={1.6} aria-hidden />
              <h2>Cộng đồng</h2>
              {invite && (
                <>
                  <p>Bạn có câu hỏi về đàn nuôi? Đăng ký để bình luận và trao đổi kinh nghiệm với các chủ trại.</p>
                  <Link className="button og-df-pill og-df-pill-primary" href="/cong-dong/dang-ky">
                    Đăng ký Cộng đồng
                  </Link>
                </>
              )}
              <Link className="journal-more" href="/cong-dong">
                Vào Cộng đồng <ArrowRight size={18} aria-hidden />
              </Link>
            </HomeReveal>
            {!!posts.length && (
              <div className="journal-posts">
                {posts.map((post) => (
                  <Link key={post.id} href={post.href} prefetch={false}>
                    <div>
                      <div className="journal-byline">
                        <strong>{post.author}</strong>
                        {post.generated && <span>Có AI hỗ trợ</span>}
                        <time dateTime={post.dateTime}>{post.dateLabel}</time>
                      </div>
                      <h3>{post.title}</h3>
                      <div className="journal-reactions">
                        <span>{post.topic}</span>
                        <Heart size={16} aria-label="Lượt thích" />
                        {post.likes ?? 0}
                        <MessageCircle size={16} aria-label="Bình luận" />
                        {post.comments ?? 0}
                      </div>
                    </div>
                    {post.image && <img src={post.image} loading="lazy" alt="" />}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
