import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { hasArticleContent, sanitizeArticleHtml, validArticleImage } from "../lib/website-article-html.cjs";

const archive = JSON.parse(await readFile(new URL("../content/nam-thanh-articles.json", import.meta.url), "utf8"));
const counts = { "thong-tin-thi-truong": 95, "kien-thuc": 16, "tuyen-dung": 1 };
const imported = Object.fromEntries(Object.keys(counts).map(key => [key, 0]));
const slugs = new Set();
const rows = archive.map(article => {
  const categories = article.categories.filter(key => Object.hasOwn(counts, key));
  assert.equal(categories.length, 1, `Ambiguous category for ${article.slug}`);
  assert.match(article.slug, /^[a-z0-9][a-z0-9-]{0,159}$/);
  assert.ok(!slugs.has(article.slug), `Duplicate slug ${article.slug}`);
  assert.ok(article.title.trim() && article.title.length <= 240 && article.excerpt.length <= 600, `Unexpected text size in ${article.slug}`);
  slugs.add(article.slug);
  const category = categories[0];
  imported[category]++;
  const body = sanitizeArticleHtml(article.body, "archive");
  assert.ok(hasArticleContent(body), `Empty body for ${article.slug}`);
  const imageCount = html => html.match(/<img\b/gi)?.length ?? 0;
  assert.equal(imageCount(body), imageCount(article.body), `Image removed from ${article.slug}`);
  assert.ok(!article.image || validArticleImage(article.image, "archive"), `Invalid cover image in ${article.slug}`);
  const date = new Date(`${article.date}T00:00:00.000Z`).toISOString();
  return { slug: article.slug, category, title: article.title, excerpt: article.excerpt, image: article.image || null, body,
    status: "published", legacy: true, published_at: date, updated_at: date };
});
assert.deepEqual(imported, counts);

const [mode, project] = process.argv.slice(2);
if (mode === "--check") {
  console.log(JSON.stringify({ articles: rows.length, categories: imported }));
} else if (mode === "--sql") {
  const json = JSON.stringify(rows).replaceAll("'", "''");
  console.log(`insert into public.website_articles (slug, category, title, excerpt, image, body, status, legacy, published_at, updated_at)
select slug, category, title, excerpt, image, body, status, legacy, published_at, updated_at
from jsonb_to_recordset('${json}'::jsonb) as incoming(slug text, category text, title text, excerpt text, image text, body text,
  status text, legacy boolean, published_at timestamptz, updated_at timestamptz)
on conflict (slug) do nothing;`);
} else if (mode === "--project" && /^[a-z0-9]{20}$/.test(project ?? "")) {
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (url.origin !== `https://${project}.supabase.co` || !process.env.SUPABASE_SECRET_KEY) throw new Error("Supabase project or key mismatch");
  const db = createClient(url.origin, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  for (let start = 0; start < rows.length; start += 30) {
    const { error } = await db.from("website_articles").upsert(rows.slice(start, start + 30), { onConflict: "slug", ignoreDuplicates: true });
    if (error) throw new Error(`Import stopped at row ${start + 1}: ${error.code}`);
  }
  console.log(JSON.stringify({ verified: true, project, articles: rows.length, categories: imported }));
} else {
  throw new Error("Pass --check, --sql, or --project <project-ref>");
}
