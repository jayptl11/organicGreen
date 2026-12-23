import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { WebsiteArticleForm } from "@/components/website-article-form";
import { adminListReturn } from "@/lib/admin-list-links";
import { param, type Query } from "@/lib/catalog";

export const metadata: Metadata = { title: "Thêm bài viết website" };

export default async function NewWebsiteArticle({ searchParams }: { searchParams: Promise<Query> }) {
  const back = adminListReturn(param(await searchParams, "ve"), "/quan-tri/bai-viet");
  return <section className="admin-panel">
    <div className="section-heading"><h1>Thêm bài viết</h1><Link className="inline-link" href={back}>Về danh sách bài</Link></div>
    <WebsiteArticleForm id={randomUUID()} listHref={back} />
  </section>;
}
