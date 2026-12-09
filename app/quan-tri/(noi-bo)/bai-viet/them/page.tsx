import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { WebsiteArticleForm } from "@/components/website-article-form";

export const metadata: Metadata = { title: "Thêm bài viết website" };

export default function NewWebsiteArticle() {
  return <section className="admin-panel">
    <div className="section-heading"><h1>Thêm bài viết</h1><Link className="inline-link" href="/quan-tri/bai-viet">Về danh sách bài</Link></div>
    <WebsiteArticleForm id={randomUUID()} />
  </section>;
}
