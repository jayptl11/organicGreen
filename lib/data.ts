import { randomUUID } from "node:crypto";
import { unlink, writeFile } from "node:fs/promises";
import type { Lead, LeadInput, LeadStatus, Product, ProductInput, ProductStatus } from "./catalog";
import { localDemo } from "./config";
import { requireAdmin } from "./auth";
import { serviceDatabase, publicDatabase } from "./supabase";
import {
  demoAddLead, demoImportProducts, demoLead, demoLeads, demoListProducts, demoProduct,
  demoSaveProduct, demoUpdateLead, demoUploadPath,
} from "./local-store";
import { imageFile, productSlug } from "./validation";

const bucket = "product-images";

export async function listProducts() {
  if (localDemo()) return demoListProducts(true);
  const db = publicDatabase();
  if (!db) return [];
  const { data, error } = await db.from("products").select("*").eq("status", "published").order("code");
  if (error) throw error;
  return data as Product[];
}

export async function publishedProduct(slug: string) {
  if (localDemo()) return demoProduct("slug", slug, true);
  const db = publicDatabase();
  if (!db) return null;
  const { data, error } = await db.from("products").select("*").eq("status", "published").eq("slug", slug).maybeSingle();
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

export async function saveProduct(input: ProductInput, status: ProductStatus, existing: Product | null, file: File | null, clearImage: boolean) {
  const session = await requireAdmin();
  let imageUrl = clearImage ? null : existing?.image_url ?? null;
  let uploaded: string | undefined;
  if (file) {
    const image = await imageFile(file);
    const filename = randomUUID() + "." + image.ext;
    if (session.demo) {
      demoListProducts(false);
      await writeFile(demoUploadPath(filename), image.data, { flag: "wx" });
      imageUrl = "/anh-san-pham/" + filename;
    } else {
      const storage = session.db.storage.from(bucket);
      const { error } = await storage.upload(filename, image.data, { contentType: image.mime });
      if (error) throw error;
      imageUrl = storage.getPublicUrl(filename).data.publicUrl;
    }
    uploaded = filename;
  }
  const changes = { ...input, status, image_url: imageUrl };
  try {
    if (session.demo) demoSaveProduct(changes, existing?.id);
    else if (existing) {
      const { error, data } = await session.db.from("products").update({
        ...changes, updated_at: new Date().toISOString(),
      }).eq("id", existing.id).select("id").single();
      if (error || !data) throw error || new Error("Product not found.");
    } else {
      const { error } = await session.db.from("products").insert({ ...changes, slug: productSlug(input.code) });
      if (error) throw error;
    }
  } catch (error) {
    if (uploaded) {
      if (session.demo) await unlink(demoUploadPath(uploaded)).catch(() => {});
      else await session.db.storage.from(bucket).remove([uploaded]).catch(() => {});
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
