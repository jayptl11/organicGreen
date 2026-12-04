import { randomUUID } from "node:crypto";
import { unlink, writeFile } from "node:fs/promises";
import type { Lead, LeadInput, LeadStatus, Product, ProductImage, ProductImageView, ProductInput, ProductStatus } from "./catalog";
import { localDemo } from "./config";
import { requireAdmin } from "./auth";
import { serviceDatabase, publicDatabase } from "./supabase";
import {
  demoAddLead, demoChangeProductTrash, demoImportProducts, demoLead, demoLeads, demoListProducts, demoProduct,
  demoSaveProduct, demoUpdateLead, demoUploadPath,
} from "./local-store";
import { imageFile, productSlug } from "./validation";

const bucket = "product-images";

export async function listProducts() {
  if (localDemo()) return demoListProducts(true);
  const db = publicDatabase();
  if (!db) return [];
  const { data, error } = await db.from("products").select("*").eq("status", "published").is("deleted_at", null).order("code");
  if (error) throw error;
  return data as Product[];
}

export async function publishedProduct(slug: string) {
  if (localDemo()) return demoProduct("slug", slug, true);
  const db = publicDatabase();
  if (!db) return null;
  const { data, error } = await db.from("products").select("*").eq("status", "published").is("deleted_at", null).eq("slug", slug).maybeSingle();
  if (error) throw error;
  return data as Product | null;
}

export async function allProducts() {
  const session = await requireAdmin();
  if (session.demo) return demoListProducts(false);
  const { data, error } = await session.db.from("products").select("*").order("code");
  if (error) throw error;
  return data as Product[];
}

export async function productForAdmin(id: string) {
  const session = await requireAdmin();
  if (session.demo) return demoProduct("id", id);
  const { data, error } = await session.db.from("products").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as Product | null;
}

export async function changeProductTrash(id: string, updatedAt: string, restore: boolean) {
  const session = await requireAdmin();
  if (session.demo) return demoChangeProductTrash(id, updatedAt, restore);
  const now = new Date().toISOString();
  const update = session.db.from("products").update({ deleted_at: restore ? null : now, updated_at: now })
    .eq("id", id).eq("updated_at", updatedAt);
  const { data, error } = await (restore ? update.not("deleted_at", "is", null) : update.is("deleted_at", null))
    .select("id").maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function saveProduct(input: ProductInput, status: ProductStatus, existing: Product | null,
  pictures: { previous: ProductImage | null; view: ProductImageView; file: File | null }[]) {
  const session = await requireAdmin();
  const prepared = await Promise.all(pictures.map(async ({ file, ...picture }) => ({
    ...picture, upload: file ? await imageFile(file) : null,
  })));
  const uploaded: string[] = [];
  const images: ProductImage[] = [];
  const storage = session.demo ? null : session.db.storage.from(bucket);
  try {
    for (const { upload, previous, view } of prepared) {
      if (!upload) {
        if (previous) images.push({ ...previous, view });
        continue;
      }
      const filename = randomUUID() + "." + upload.ext;
      if (storage) {
        const { error } = await storage.upload(filename, upload.data, { contentType: upload.mime });
        if (error) throw error;
        images.push({ url: storage.getPublicUrl(filename).data.publicUrl, view });
      } else {
        demoListProducts(false);
        await writeFile(demoUploadPath(filename), upload.data, { flag: "wx" });
        images.push({ url: "/anh-san-pham/" + filename, view });
      }
      uploaded.push(filename);
    }

    const changes = { ...input, status, image_url: images[0]?.url ?? null, images };
    if (session.demo) demoSaveProduct(changes, existing ?? undefined);
    else if (existing) {
      const { error, data } = await session.db.from("products").update({
        ...changes, updated_at: new Date().toISOString(),
      }).eq("id", existing.id).eq("updated_at", existing.updated_at).is("deleted_at", null).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Ảnh hoặc thông tin đã thay đổi. Tải lại trang trước khi lưu.");
    } else {
      const { error } = await session.db.from("products").insert({ ...changes, slug: productSlug(input.code) });
      if (error) throw error;
    }
  } catch (error) {
    if (uploaded.length) {
      if (storage) await storage.remove(uploaded).catch(() => {});
      else await Promise.allSettled(uploaded.map((filename) => unlink(demoUploadPath(filename))));
    }
    throw error;
  }
}

export async function importProducts(rows: ProductInput[]) {
  const session = await requireAdmin();
  if (session.demo) return demoImportProducts(rows);
  const { data, error } = await session.db.rpc("import_og_products", {
    p_rows: rows.map((row) => ({ ...row, slug: productSlug(row.code) })),
  });
  if (error) throw error;
  return data as number;
}

export async function addLead(input: LeadInput, submission: string) {
  if (localDemo()) return demoAddLead(input, submission);
  const { error } = await serviceDatabase().from("leads").insert({ ...input, submission_id: submission });
  if (error && error.code !== "23505") throw error;
}

export async function listLeads(status?: LeadStatus) {
  const session = await requireAdmin();
  if (session.demo) return demoLeads(status);
  let request = session.db.from("leads").select("*").order("created_at", { ascending: false });
  if (status) request = request.eq("status", status);
  const { data, error } = await request;
  if (error) throw error;
  return data as Lead[];
}

export async function leadForAdmin(id: string) {
  const session = await requireAdmin();
  if (session.demo) return demoLead(id);
  const { data, error } = await session.db.from("leads").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as Lead | null;
}

export async function changeLeadStatus(id: string, status: LeadStatus) {
  const session = await requireAdmin();
  if (session.demo) return demoUpdateLead(id, status);
  const { error } = await session.db.from("leads").update({ status }).eq("id", id).select("id").single();
  if (error) throw error;
}

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
