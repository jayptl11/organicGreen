"use server";

import { choices } from "@/lib/season";
import { randomUUID } from "node:crypto";
import { stat, unlink, writeFile } from "node:fs/promises";
import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { demoSaveSiteContent, demoSiteContent, demoUploadPath } from "@/lib/local-store";
import { resolveSiteContent, siteContentTag } from "@/lib/site-content-data";
import { contentLimits, contentLink, editableSectionFields, siteSections, validGalleryOrder, type SectionKey } from "@/lib/site-content";
import { siteVideoBucket, siteVideoFilename, siteVideoMaxMb, siteVideoMime, validSiteVideoSize } from "@/lib/site-video";
import { imageFile } from "@/lib/validation";

export async function prepareSiteVideoUpload(size: number) {
  const admin = await requireAdmin();
  if (!validSiteVideoSize(size)) return { error: `Chọn video MP4 tối đa ${siteVideoMaxMb} MB.` };

  const filename = `${randomUUID()}.mp4`;
  if (admin.demo) return { filename, uploadUrl: `/anh-san-pham/${filename}` };

  const { data, error } = await admin.db.storage.from(siteVideoBucket).createSignedUploadUrl(filename);
  if (error) return { error: "Chưa mở được nơi lưu video. Vui lòng thử lại." };
  return { filename, uploadUrl: data.signedUrl };
}

export async function saveSiteSection(key: SectionKey, revision: number, form: FormData) {
  const admin = await requireAdmin();
  if (typeof key !== "string" || !Object.hasOwn(siteSections, key) || !Number.isSafeInteger(revision) || revision < 0) {
    return { error: "Khối nội dung không hợp lệ." };
  }

  const changed = { error: "Nội dung đã thay đổi. Tải lại trang trước khi cập nhật." };
  const storage = admin.demo ? null : admin.db.storage.from("site-images");
  const uploaded: string[] = [];
  try {
    const current = admin.demo ? demoSiteContent().find((row) => row.section === key) :
      await admin.db.from("site_content").select("content,revision").eq("section", key).maybeSingle().then(({ data, error }) => {
        if (error) throw error;
        return data ?? undefined;
      });
    if ((current?.revision ?? 0) !== revision) return changed;

    const previous = resolveSiteContent(key, current).values as Record<string, string>;
    const values = { ...previous };
    const files: { name: string; file: File }[] = [];
    for (const [name, field] of editableSectionFields(key)) {
      const raw = form.get(name);
      if (field.kind === "image") {
        if (raw instanceof File && raw.size > 0) files.push({ name, file: raw });
        continue;
      }
      if (field.kind === "video") {
        if (raw === null || raw === previous[name]) continue;
        if (typeof raw !== "string" || !siteVideoFilename.test(raw)) return { error: "Video chưa được tải lên. Vui lòng chọn lại file MP4." };
        if (admin.demo) {
          const file = await stat(demoUploadPath(raw)).catch(() => null);
          if (!file?.isFile() || !validSiteVideoSize(file.size)) return { error: "Chưa tìm thấy video đã tải lên." };
          values[name] = `/anh-san-pham/${raw}`;
        } else {
          const videos = admin.db.storage.from(siteVideoBucket);
          const { data, error } = await videos.info(raw);
          if (error || !validSiteVideoSize(data.size ?? 0) || data.contentType !== siteVideoMime) {
            return { error: "Chưa xác nhận được video MP4 đã tải lên. Vui lòng thử lại." };
          }
          values[name] = videos.getPublicUrl(raw).data.publicUrl;
        }
        continue;
      }
      if (key === "home-journey" && raw === null) continue;
      const value = typeof raw === "string" ? raw.trim() : "";
      if (key === "seasonal-effects" && !Object.hasOwn(choices[name as keyof typeof choices],value)) {
        return { error: "Cài đặt hiệu ứng chưa hợp lệ." };
      }
      if (key === "home-journey" && name.startsWith("order") && !validGalleryOrder(value)) {
        return { error: "Thứ tự ảnh chưa hợp lệ. Vui lòng sắp xếp lại." };
      }
      if (!value && !field.optional) return { error: `Điền ${field.label.toLowerCase()}.` };
      if (value.length > contentLimits[field.kind]) return { error: `${field.label} vượt quá độ dài cho phép.` };
      if (value && field.kind === "https" && !contentLink(value)) {
        return { error: `${field.label} chưa hợp lệ.` };
      }
      if (field.kind === "year" && !/^\d{4}$/.test(value)) return { error: "Nhập năm có 4 chữ số." };
      if (field.kind === "phone" && value && !/^\+?[\d\s().-]+$/.test(value)) return { error: "Hotline chưa hợp lệ." };
      if (field.kind === "phone" && value && !/^\+?\d{8,15}$/.test(value.replace(/[^\d+]/g, ""))) return { error: "Hotline phải có từ 8 đến 15 chữ số." };
      values[name] = value;
    }
    if (files.reduce((sum, { file }) => sum + file.size, 0) > 3 * 1024 * 1024) return { error: "Tổng ảnh mới mỗi lần cập nhật tối đa 3 MB." };
    const images = await Promise.all(files.map(async ({ name, file }) => ({ name, image: await imageFile(file) })));
    for (const { name, image } of images) {
      const filename = `${randomUUID()}.${image.ext}`;
      if (storage) {
        const { error } = await storage.upload(filename, image.data, { contentType: image.mime });
        if (error) throw error;
        values[name] = storage.getPublicUrl(filename).data.publicUrl;
      } else {
        await writeFile(demoUploadPath(filename), image.data, { flag: "wx" });
        values[name] = `/anh-san-pham/${filename}`;
      }
      uploaded.push(filename);
    }

    let success = false;
    if (admin.demo) success = demoSaveSiteContent(key, values, revision);
    else {
      const rows = admin.db.from("site_content");
      const result = revision === 0 ? await rows.insert({ section: key, content: values }).select("revision").maybeSingle() :
        await rows.update({ content: values, revision: revision + 1 }).eq("section", key).eq("revision", revision).select("revision").maybeSingle();
      if (result.error && result.error.code !== "23505") throw result.error;
      success = Boolean(result.data);
    }
    if (!success) throw new Error(changed.error);
    uploaded.length = 0;

    updateTag(siteContentTag);
    if (key === "contact-details" || key === "seasonal-effects") revalidatePath("/", "layout");
    else if (key === "about-story") {
      revalidatePath("/gioi-thieu");
      revalidatePath("/");
    } else revalidatePath(key.startsWith("about-") ? "/gioi-thieu" : key.startsWith("home-") ? "/" : "/lien-he");
    return { values, revision: revision + 1 };
  } catch (failure) {
    if (uploaded.length) {
      if (storage) await storage.remove(uploaded).catch(() => {});
      else await Promise.allSettled(uploaded.map((name) => unlink(demoUploadPath(name))));
    }
    const detail = failure as { message?: string };
    return { error: detail.message?.startsWith("Ảnh") || detail.message?.startsWith("Chọn ảnh") || detail.message === changed.error ?
      detail.message : "Chưa cập nhật được nội dung. Vui lòng thử lại." };
  }
}
