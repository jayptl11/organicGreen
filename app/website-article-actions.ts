"use server";

import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { uuid } from "@/lib/data";
import { demoUploadPath } from "@/lib/local-store";
import { field, imageFile } from "@/lib/validation";
import { adminDetailHref, adminListReturn } from "@/lib/admin-list-links";
import { articleImagePath, websiteArticleImageBucket, websiteArticlePath, websiteArticleTitleSlug, websiteCategories, type WebsiteArticleFields, type WebsiteCategory } from "@/lib/website-article";
import { readWebsiteArticleForAdmin, websiteArticlesTag } from "@/lib/website-article-data";
import { hasArticleContent, sanitizeArticleHtml, validArticleImage } from "@/lib/website-article-html.cjs";
import { demoCreateWebsiteArticle, demoDeleteWebsiteArticle, demoSaveWebsiteArticle, demoSetWebsiteArticleStatus } from "@/lib/website-article-local";

export type ArticleFeedback = { error?: string; bodyError?: string; success?: boolean };
const adminRoot = "/quan-tri/bai-viet";
const staleArticle = { error: "Bài đã thay đổi ở nơi khác. Tải lại trang trước khi lưu." };

function refreshArticle(slug: string, id: string) {
  updateTag(websiteArticlesTag);
  revalidatePath("/kien-thuc");
  if (slug) revalidatePath(websiteArticlePath(slug));
  revalidatePath("/sitemap.xml");
  revalidatePath(adminRoot);
  revalidatePath(`${adminRoot}/${id}`);
  revalidatePath(`${adminRoot}/${id}/xem-truoc`);
}

export async function uploadWebsiteArticleImage(form: FormData): Promise<{ src?: string; error?: string }> {
  const admin = await requireAdmin();
  const id = field(form, "id");
  const file = form.get("image");
  if (!uuid.test(id) || !(file instanceof File) || !file.size) return { error: "Chọn ảnh để tải lên." };
  try {
    const image = await imageFile(file);
    const name = `${randomUUID()}.${image.ext}`;
    if (admin.demo) {
      await writeFile(demoUploadPath(`website-${id}-${name}`), image.data, { flag: "wx" });
    } else {
      const { error } = await admin.db.storage.from(websiteArticleImageBucket).upload(`${id}/${name}`, image.data, { contentType: image.mime });
      if (error) throw error;
    }
    return { src: articleImagePath(id, name) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return { error: message.startsWith("Chọn ảnh") || message.startsWith("Ảnh phải") ? message : "Chưa tải được ảnh. Vui lòng thử lại." };
  }
}

export async function saveWebsiteArticle(_previous: ArticleFeedback, form: FormData): Promise<ArticleFeedback> {
  const admin = await requireAdmin();
  const id = field(form, "id");
  const rawRevision = field(form, "revision");
  const revision = Number(rawRevision);
  if (!uuid.test(id) || !/^\d+$/.test(rawRevision) || !Number.isSafeInteger(revision)) return staleArticle;
  const title = field(form, "title");
  const category = field(form, "category");
  const excerpt = field(form, "excerpt");
  const image = field(form, "image");
  const rawBody = field(form, "body");
  if (!title || title.length > 240) return { error: "Nhập tiêu đề từ 1 đến 240 ký tự." };
  if (!Object.hasOwn(websiteCategories, category)) return { error: "Chọn chuyên mục cho bài viết." };
  if (excerpt.length > 600 || rawBody.length > 120000) return { error: "Mô tả hoặc nội dung vượt quá độ dài cho phép." };
  if (image && !validArticleImage(image, id)) return { error: "Chọn lại ảnh bìa từ máy." };

  const fields: WebsiteArticleFields = { title, category: category as WebsiteCategory, excerpt, image: image || null, body: sanitizeArticleHtml(rawBody, id) };
  if (fields.body.length > 120000) return { error: "Nội dung vượt quá độ dài cho phép." };
  const publishNow = field(form, "publish_after_save") === "1";
  if (publishNow && !hasArticleContent(fields.body)) return { bodyError: "Nhập nội dung bài viết trước khi xuất bản." };
  const now = new Date().toISOString();
  let slug = "";
  try {
    if (revision === 0) {
      const base = websiteArticleTitleSlug(title);
      slug = base;
      const insertPayload = publishNow
        ? { ...fields, id, slug, status: "published" as const, published_at: now }
        : { ...fields, id, slug };
      if (admin.demo) {
        if (!demoCreateWebsiteArticle(id, slug, fields, now, publishNow)) {
          slug = `${base}-${id.slice(0, 8)}`;
          if (!demoCreateWebsiteArticle(id, slug, fields, now, publishNow)) return staleArticle;
        }
      } else {
        let { error } = await admin.db.from("website_articles").insert(insertPayload);
        if (error?.code === "23505") {
          slug = `${base}-${id.slice(0, 8)}`;
          ({ error } = await admin.db.from("website_articles").insert({ ...insertPayload, slug }));
        }
        if (error?.code === "23505") return staleArticle;
        if (error) throw error;
      }
    } else {
      const current = await readWebsiteArticleForAdmin(id);
      if (!current || current.revision !== revision) return staleArticle;
      if (current.status === "published" && !hasArticleContent(fields.body)) return { bodyError: "Bài đã xuất bản cần có nội dung." };
      slug = current.slug;
      const publishPatch = publishNow ? { status: "published" as const, published_at: current.published_at ?? now } : undefined;
      if (admin.demo) {
        if (!demoSaveWebsiteArticle(id, revision, fields, now, publishPatch)) return staleArticle;
      } else {
        const { data, error } = await admin.db.from("website_articles")
          .update({ ...fields, ...(publishPatch ?? {}), updated_at: now, revision: revision + 1 })
          .eq("id", id).eq("revision", revision).select("id").maybeSingle();
        if (error) throw error;
        if (!data) return staleArticle;
      }
    }
  } catch {
    return { error: "Chưa lưu được bài. Vui lòng thử lại." };
  }

  refreshArticle(slug, id);
  revalidatePath("/quan-tri");
  if (revision === 0) redirect(adminDetailHref(`${adminRoot}/${id}?da-luu=${publishNow ? "xuat-ban" : "1"}`, adminListReturn(field(form, "ve"), adminRoot)));
  return { success: true };
}

export async function deleteWebsiteArticleAction(_previous: ArticleFeedback, form: FormData): Promise<ArticleFeedback> {
  const admin = await requireAdmin();
  const id = field(form, "id");
  const revision = Number(field(form, "revision"));
  if (!uuid.test(id) || !Number.isSafeInteger(revision) || revision < 1) return staleArticle;

  let slug = "";
  try {
    const article = await readWebsiteArticleForAdmin(id);
    if (!article || article.revision !== revision) return staleArticle;
    if (article.status === "published") return { error: "Cần ẩn bài viết trước khi xóa." };
    slug = article.slug;
    if (admin.demo) {
      if (!demoDeleteWebsiteArticle(id, revision)) return staleArticle;
    } else {
      const { data, error } = await admin.db.from("website_articles")
        .delete().eq("id", id).eq("revision", revision).neq("status", "published").select("id").maybeSingle();
      if (error) throw error;
      if (!data) return staleArticle;
    }
  } catch {
    return { error: "Chưa xóa được bài viết. Vui lòng thử lại." };
  }

  refreshArticle(slug, id);
  revalidatePath("/quan-tri");
  redirect(`${adminRoot}?da-xoa=1`);
}

export async function changeWebsiteArticleStatus(_previous: ArticleFeedback, form: FormData): Promise<ArticleFeedback> {
  const admin = await requireAdmin();
  const id = field(form, "id");
  const revision = Number(field(form, "revision"));
  const status = field(form, "status");
  if (!uuid.test(id) || !Number.isSafeInteger(revision) || revision < 1 || (status !== "published" && status !== "hidden")) return staleArticle;

  let slug: string;
  try {
    const article = await readWebsiteArticleForAdmin(id);
    if (!article || article.revision !== revision) return staleArticle;
    if (status === "published" && !hasArticleContent(article.body)) return { error: "Thêm nội dung trước khi xuất bản." };
    slug = article.slug;
    const now = new Date().toISOString();
    const date = article.published_at ?? (status === "published" ? now : null);
    if (admin.demo) {
      if (!demoSetWebsiteArticleStatus(id, revision, status, date, now)) return staleArticle;
    } else {
      const { data, error } = await admin.db.from("website_articles")
        .update({ status, published_at: date, updated_at: now, revision: revision + 1 })
        .eq("id", id).eq("revision", revision).select("id").maybeSingle();
      if (error) throw error;
      if (!data) return staleArticle;
    }
  } catch {
    return { error: "Chưa cập nhật được trạng thái bài. Vui lòng thử lại." };
  }
  refreshArticle(slug, id);
  return { success: true };
}
