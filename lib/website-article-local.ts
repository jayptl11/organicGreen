import { randomUUID } from "node:crypto";
import { store } from "./local-store";
import type { WebsiteArticle, WebsiteArticleFields, WebsiteArticleStatus, WebsiteCategory } from "./website-article";
import { sanitizeArticleHtml, validArticleImage } from "./website-article-html.cjs";
import legacyArticles from "@/content/nam-thanh-articles.json";

let articlesReady = false;

function articleStore() {
  const db = store();
  if (articlesReady) return db;
  db.exec(`create table if not exists website_articles (
    id text primary key, slug text unique not null, category text not null, title text not null,
    excerpt text not null, image text, body text not null, status text not null default 'draft', legacy integer not null default 0,
    published_at text, updated_at text not null, revision integer not null default 1
  )`);
  const insert = db.prepare(`insert into website_articles (id, slug, category, title, excerpt, image, body, status, legacy, published_at, updated_at)
    values (?, ?, ?, ?, ?, ?, ?, 'published', 1, ?, ?) on conflict(slug) do nothing`);
  for (const article of legacyArticles) {
    const category = article.categories.find(key => key !== "tin-tuc");
    if (!category) continue;
    const id = randomUUID();
    insert.run(id, article.slug, category, article.title, article.excerpt,
      validArticleImage(article.image, id) ? article.image : null, sanitizeArticleHtml(article.body, id), article.date, article.date);
  }
  articlesReady = true;
  return db;
}

export function demoWebsiteArticles({ category, status, search = "", offset, limit, publicList = false }: {
  category?: WebsiteCategory; status?: WebsiteArticleStatus; search?: string; offset: number; limit: number; publicList?: boolean;
}) {
  const db = articleStore();
  const conditions: string[] = [];
  const params: string[] = [];
  if (category) { conditions.push("category = ?"); params.push(category); }
  if (status) { conditions.push("status = ?"); params.push(status); }
  if (search) { conditions.push("instr(lower(title), lower(?)) > 0"); params.push(search); }
  const where = conditions.length ? ` where ${conditions.join(" and ")}` : "";
  const order = publicList ? "published_at desc, id" : "updated_at desc, id";
  const count = Number(db.prepare(`select count(*) as total from website_articles${where}`).get(...params)?.total ?? 0);
  const rows = db.prepare(`select * from website_articles${where} order by ${order} limit ? offset ?`).all(...params, limit, offset)
    .map(row => ({ ...row, legacy: Boolean(row.legacy) }) as WebsiteArticle);
  return { rows, count };
}

export function demoWebsiteArticle(key: "id" | "slug", value: string, published = false) {
  const row = articleStore().prepare(`select * from website_articles where ${key} = ?${published ? " and status = 'published'" : ""}`).get(value);
  return row ? { ...row, legacy: Boolean(row.legacy) } as WebsiteArticle : null;
}

export function demoCreateWebsiteArticle(id: string, slug: string, fields: WebsiteArticleFields, now: string, publish = false) {
  return articleStore().prepare(`insert into website_articles (id, slug, category, title, excerpt, image, body, status, published_at, updated_at)
    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict(slug) do nothing`)
    .run(id, slug, fields.category, fields.title, fields.excerpt, fields.image, fields.body,
      publish ? "published" : "draft", publish ? now : null, now).changes === 1;
}

export function demoSaveWebsiteArticle(
  id: string, revision: number, fields: WebsiteArticleFields, now: string,
  publish?: { status: "published"; published_at: string },
) {
  if (publish) {
    return articleStore().prepare(`update website_articles set category = ?, title = ?, excerpt = ?, image = ?, body = ?, status = ?, published_at = ?, updated_at = ?, revision = ?
      where id = ? and revision = ?`)
      .run(fields.category, fields.title, fields.excerpt, fields.image, fields.body, publish.status, publish.published_at, now, revision + 1, id, revision).changes === 1;
  }
  return articleStore().prepare(`update website_articles set category = ?, title = ?, excerpt = ?, image = ?, body = ?, updated_at = ?, revision = ?
    where id = ? and revision = ?`).run(fields.category, fields.title, fields.excerpt, fields.image, fields.body, now, revision + 1, id, revision).changes === 1;
}

export function demoSetWebsiteArticleStatus(id: string, revision: number, status: "published" | "hidden", date: string | null, now: string) {
  return articleStore().prepare(`update website_articles set status = ?, published_at = ?, updated_at = ?, revision = ? where id = ? and revision = ?`)
    .run(status, date, now, revision + 1, id, revision).changes === 1;
}

export function demoDeleteWebsiteArticle(id: string, revision: number) {
  return articleStore().prepare(`delete from website_articles where id = ? and revision = ? and status <> 'published'`)
    .run(id, revision).changes === 1;
}
