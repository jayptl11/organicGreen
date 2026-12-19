import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { WebsiteArticleView } from "@/components/website-article-view";
import { formatArticleTitle } from "@/lib/legacy-articles";
import { readPublishedWebsiteArticle } from "@/lib/website-article-data";
import { websiteArticlePath } from "@/lib/website-article";

type Props = { params: Promise<{ slug: string }> };
const articleAt = cache(readPublishedWebsiteArticle);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await articleAt((await params).slug);
  if (!article) return { title: "Không tìm thấy bài viết", robots: { index: false, follow: false } };
  const title = article.legacy ? formatArticleTitle(article.title) : article.title;
  return {
    title, description: article.excerpt || undefined,
    alternates: { canonical: websiteArticlePath(article.slug) },
    openGraph: { type: "article", title, description: article.excerpt || undefined, publishedTime: article.published_at || undefined,
      images: article.image ? [article.image] : undefined },
  };
}

export default async function KnowledgeArticle({ params }: Props) {
  const article = await articleAt((await params).slug);
  if (!article) notFound();
  return <WebsiteArticleView article={article} shareable />;
}
