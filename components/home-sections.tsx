"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { HomeReveal } from "./home-effects";
import { articleCategoryUrl } from "@/lib/article-categories";

export type HomeNewsItem = {
  id: string;
  href: string;
  title: string;
  category?: string;
  image?: string | null;
  topic?: string;
  dateLabel?: string;
  dateTime?: string;
};

export function HomeNewsSection({ articles, community, invite }: {
  articles: HomeNewsItem[]; community: HomeNewsItem[]; invite: boolean;
}) {
  const groups = [
    { tone: "market", title: "Thông tin thị trường", href: articleCategoryUrl("thong-tin-thi-truong"),
      posts: articles.filter(item => item.category === "thong-tin-thi-truong") },
    { tone: "knowledge", title: "Kiến thức chăn nuôi", href: articleCategoryUrl("kien-thuc"),
      posts: articles.filter(item => item.category === "kien-thuc") },
    { tone: "community", title: "Cộng đồng", href: "/cong-dong", posts: community },
  ].filter(group => group.posts.length);

  if (!groups.length && !invite) return null;
  return <div className="og-df-news og-home-section">
    <div className="og-home-wrap">
      <div className="farm-journal">
        {groups.map(group => <section key={group.href} data-group={group.tone}>
          <h2><Link href={group.href}>{group.title}<ChevronRight size={21} aria-hidden="true" /></Link></h2>
          {group.posts.map((item, index) => <article key={item.id}>
            <Link href={item.href}>
              {index === 0 && <figure>
                <img src={item.image || "/assets/nam-thanh/99e8934c7e6e350f.webp"} alt="" loading="lazy" />
              </figure>}
              <div className="journal-meta">
                {item.topic && <span>{item.topic}</span>}
                {item.dateLabel && !item.title.includes(item.dateLabel) && <time dateTime={item.dateTime}>{item.dateLabel}</time>}
              </div>
              <h3>{item.title}</h3>
            </Link>
          </article>)}
        </section>)}
      </div>
      {invite && <HomeReveal variant="fadeUp" className="journal-invite">
        <div>
          <h2>Bạn có câu hỏi về đàn nuôi?</h2>
          <p>Đăng ký để bình luận và trao đổi kinh nghiệm với các chủ trại.</p>
        </div>
        <Link className="button og-df-pill og-df-pill-primary" href="/cong-dong/dang-ky">
          Đăng ký Cộng đồng <ChevronRight size={18} aria-hidden="true" />
        </Link>
      </HomeReveal>}
    </div>
  </div>;
}
