import { readFile } from "node:fs/promises";
import { adminSession } from "@/lib/auth";
import { localDemo } from "@/lib/config";
import { uuid } from "@/lib/data";
import { demoUploadPath } from "@/lib/local-store";
import { publicDatabase, serviceDatabase } from "@/lib/supabase";
import { articleImagePath, websiteArticleImageBucket, websiteArticleImageFile } from "@/lib/website-article";
import { demoWebsiteArticle } from "@/lib/website-article-local";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const notFound = () => new Response(null, { status: 404, headers });

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params;
  if (!uuid.test(id) || !websiteArticleImageFile.test(file)) return notFound();
  const src = articleImagePath(id, file);
  const db = publicDatabase();
  const demo = localDemo();
  const article = demo ? demoWebsiteArticle("id", id, true) : (await db?.from("website_articles").select("image,body")
    .eq("id", id).eq("status", "published").maybeSingle())?.data;
  const publishedImage = article?.image === src || article?.body.includes(`src="${src}"`);
  if (!publishedImage && !await adminSession()) return notFound();

  if (demo) {
    const bytes = await readFile(demoUploadPath(`website-${id}-${file}`)).catch(() => null);
    const mime = file.endsWith(".jpg") ? "image/jpeg" : file.endsWith(".png") ? "image/png" : "image/webp";
    return bytes ? new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": mime } }) : notFound();
  }
  if (!db || !process.env.SUPABASE_SECRET_KEY) return notFound();
  const { data, error } = await serviceDatabase().storage.from(websiteArticleImageBucket).download(`${id}/${file}`);
  return data && !error ? new Response(data, { headers }) : notFound();
}
