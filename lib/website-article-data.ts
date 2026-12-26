import { unstable_cache } from "next/cache";
import { requireAdmin } from "./auth";
import { localDemo } from "./config";
import { demoWebsiteArticle, demoWebsiteArticles } from "./website-article-local";
import { publicDatabase } from "./supabase";
import { websiteArticlePageSize, websiteArticleSlug, type AdminWebsiteArticleRow, type WebsiteArticle, type WebsiteArticleCard, type WebsiteArticleStatus, type WebsiteCategory } from "./website-article";

export const websiteArticlesTag = "og-website-articles";
const cardFields = "id,slug,category,title,excerpt,image,published_at,legacy";
const articleFields = `${cardFields},body,status,updated_at,revision`;

async function listPublished(category: WebsiteCategory, page: number): Promise<{ rows: WebsiteArticleCard[]; count: number }> {
  const offset = (page - 1) * websiteArticlePageSize;
  if (localDemo()) return demoWebsiteArticles({ category, status: "published", offset, limit: websiteArticlePageSize, publicList: true });
  const db = publicDatabase();
  if (!db) return { rows: [], count: 0 };
  const { data, count, error } = await db.from("website_articles").select(cardFields, { count: "exact" })
    .eq("category", category).eq("status", "published").order("published_at", { ascending: false }).order("id")
    .range(offset, offset + websiteArticlePageSize - 1);
  if (error) throw error;
  return { rows: data as WebsiteArticleCard[], count: count ?? 0 };
}

const cachedList = unstable_cache(listPublished, ["og-website-article-list"], { tags: [websiteArticlesTag], revalidate: 60 });
export function readPublishedWebsiteArticles(category: WebsiteCategory, page: number) {
  return localDemo() ? listPublished(category, page) : cachedList(category, page);
}

async function latestPublished(category: WebsiteCategory): Promise<WebsiteArticleCard[]> {
  if (localDemo()) return demoWebsiteArticles({ category, status: "published", offset: 0, limit: 2, publicList: true }).rows;
  const db = publicDatabase();
  if (!db) return [];
  const { data, error } = await db.from("website_articles").select(cardFields)
    .eq("category", category).eq("status", "published")
    .order("published_at", { ascending: false, nullsFirst: false }).order("id").limit(2);
  if (error) throw error;
  return data as WebsiteArticleCard[];
}

const cachedLatest = unstable_cache(latestPublished, ["og-website-article-latest"], { tags: [websiteArticlesTag], revalidate: 60 });
export function readLatestPublishedWebsiteArticles(category: WebsiteCategory) {
  return localDemo() ? latestPublished(category) : cachedLatest(category);
}

const missing = new Error("Article not found");
const cachedArticle = unstable_cache(async (slug: string) => {
  const db = publicDatabase();
  if (!db) throw missing;
  const { data, error } = await db.from("website_articles").select(articleFields).eq("slug", slug).eq("status", "published").maybeSingle();
  if (error) throw error;
  if (!data) throw missing;
  return data as WebsiteArticle;
}, ["og-website-article"], { tags: [websiteArticlesTag], revalidate: 60 });

export async function readPublishedWebsiteArticle(slug: string): Promise<WebsiteArticle | null> {
  if (!websiteArticleSlug.test(slug)) return null;
  if (localDemo()) return demoWebsiteArticle("slug", slug, true);
  try { return await cachedArticle(slug); }
  catch (error) { if (error === missing) return null; throw error; }
}

export async function listWebsiteArticlesForAdmin(filters: {
  category?: WebsiteCategory; status?: WebsiteArticleStatus; search?: string; offset: number; limit: number;
}): Promise<{ rows: AdminWebsiteArticleRow[]; count: number }> {
  const admin = await requireAdmin();
  if (admin.demo) return demoWebsiteArticles(filters);
  const { db } = admin;
  function articleQuery(head = false) {
    let query = db.from("website_articles").select("id,slug,category,title,excerpt,image,status,updated_at,revision", { count: "exact", head });
    if (filters.category) query = query.eq("category", filters.category);
    if (filters.status) query = query.eq("status", filters.status);
    if (filters.search) query = query.ilike("title", `%${filters.search.replace(/[\\%_*]/g, "\\$&")}%`);
    return query;
  }
  const { data, count, error } = await articleQuery().order("updated_at", { ascending: false }).order("id")
    .range(filters.offset, filters.offset + filters.limit - 1);
  if (error?.code === "PGRST103") {
    // PostgREST omits the count when the requested page lies beyond the last row.
    const result = await articleQuery(true);
    if (result.error) throw result.error;
    return { rows: [], count: result.count ?? 0 };
  }
  if (error) throw error;
  return { rows: data as AdminWebsiteArticleRow[], count: count ?? 0 };
}

export async function readWebsiteArticleForAdmin(id: string): Promise<WebsiteArticle | null> {
  const admin = await requireAdmin();
  if (admin.demo) return demoWebsiteArticle("id", id);
  const { data, error } = await admin.db.from("website_articles").select(articleFields).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as WebsiteArticle | null;
}

export async function websiteArticlesForSitemap(): Promise<Pick<WebsiteArticle, "slug" | "updated_at">[]> {
  const db = publicDatabase();
  if (!db) return [];
  const rows: Pick<WebsiteArticle, "slug" | "updated_at">[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await db.from("website_articles").select("slug,updated_at").eq("status", "published")
      .order("id").range(offset, offset + size - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < size) return rows;
  }
}
