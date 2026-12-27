import { randomUUID } from "node:crypto";
import { unlink, writeFile } from "node:fs/promises";
import { dupeKey, type Category, type Lead, type LeadInput, type LeadStatus, type Product, type ProductCardData, type ProductImage, type ProductImageView, type ProductInput, type ProductStatus } from "./catalog";
import { localDemo, supabaseConnection } from "./config";
import { requireAdmin } from "./auth";
import { serviceDatabase, publicDatabase } from "./supabase";
import {
  demoAddLead, demoDeleteProduct, demoImportProducts, demoLead, demoLeads, demoListProducts, demoProduct,
  demoPublishAllDraftProducts, demoReferencedProductImageUrls, demoSaveProduct, demoUpdateLead,
  demoUpdateProductStatus, demoUploadPath,
} from "./local-store";
import {
  cleanupOrphanedProductImageFiles, findReferencedManagedFilesByUrl, managedProductImageUrl, originFromUrl,
  productImageBucket, unusedManagedProductImageFiles, type ProductImageCleanupTarget, type ProductImageRefRow,
} from "./product-image-cleanup";
import { imageFile, productSlug } from "./validation";

const bucket = productImageBucket;

type AdminSession = Awaited<ReturnType<typeof requireAdmin>>;

function productImageCleanupTarget(session: AdminSession): ProductImageCleanupTarget {
  if (session.demo) return { mode: "demo" };
  return { mode: "supabase", supabaseOrigin: originFromUrl(supabaseConnection()?.url) };
}

async function findReferencedManagedFiles(
  session: AdminSession,
  files: readonly string[],
  target: ProductImageCleanupTarget,
): Promise<ReadonlySet<string>> {
  if (session.demo) {
    const referenced = new Set<string>();
    const pairs: { file: string; url: string }[] = [];
    for (const file of files) {
      const url = managedProductImageUrl(file, target);
      if (!url) referenced.add(file);
      else pairs.push({ file, url });
    }
    const hits = demoReferencedProductImageUrls(pairs.map(({ url }) => url));
    for (const { file, url } of pairs) {
      if (hits.has(url)) referenced.add(file);
    }
    return referenced;
  }
  return findReferencedManagedFilesByUrl(files, target, {
    async hasCoverReference(url) {
      const { data, error } = await session.db
        .from("products")
        .select("id")
        .eq("image_url", url)
        .limit(1);
      if (error) throw error;
      return Boolean(data?.length);
    },
    async hasGalleryReference(url) {
      const { data, error } = await session.db
        .from("products")
        .select("id")
        .contains("images", JSON.stringify([{ url }]))
        .limit(1);
      if (error) throw error;
      return Boolean(data?.length);
    },
  });
}

async function removeManagedProductImageFiles(session: AdminSession, files: string[]) {
  if (!files.length) return;
  if (session.demo) {
    const results = await Promise.allSettled(files.map((filename) => unlink(demoUploadPath(filename))));
    const failures = results
      .filter((entry): entry is PromiseRejectedResult => entry.status === "rejected")
      .map((entry) => entry.reason)
      .filter((reason) => (reason as NodeJS.ErrnoException | null)?.code !== "ENOENT");
    if (failures.length) throw failures[0];
    return;
  }
  const { error } = await session.db.storage.from(bucket).remove(files);
  if (error) throw error;
}

async function cleanupOrphanedManagedFiles(session: AdminSession, candidates: readonly string[]) {
  if (!candidates.length) return;
  const target = productImageCleanupTarget(session);
  await cleanupOrphanedProductImageFiles({
    candidates,
    findReferencedFiles: (files) => findReferencedManagedFiles(session, files, target),
    removeFiles: (files) => removeManagedProductImageFiles(session, files),
  });
}

async function cleanupUnusedProductImages(
  session: AdminSession,
  previous: ProductImageRefRow | null,
  next: ProductImageRefRow | null,
) {
  const target = productImageCleanupTarget(session);
  const candidates = unusedManagedProductImageFiles(previous, next, target);
  if (!candidates.length) return;
  await cleanupOrphanedManagedFiles(session, candidates);
}

export async function listProducts() {
  if (localDemo()) return demoListProducts(true);
  const db = publicDatabase();
  if (!db) return [];
  const { data, error } = await db.from("products").select("*").eq("status", "published").is("deleted_at", null).order("code");
  if (error) throw error;
  return data as Product[];
}

export async function listProductCards(category: Category): Promise<ProductCardData[]> {
  if (localDemo()) return demoListProducts(true, category);
  const db = publicDatabase();
  if (!db) return [];
  const fields = "id,slug,code,name,category,animal,stage,group_name,image_url,images";
  const cards = (columns: string) => db.from("products").select(columns)
    .eq("category", category).eq("status", "published").is("deleted_at", null).order("code");
  let result = await cards(category === "thuc-an" ? fields + ",featured_rank" : fields);
  // Keep the public catalogue available during the additive schema rollout.
  if (result.error?.code === "42703" && result.error.message.includes("featured_rank")) result = await cards(fields);
  if (result.error) throw result.error;
  return result.data as unknown as ProductCardData[];
}

export async function publishedProduct(slug: string) {
  if (localDemo()) return demoProduct("slug", slug, true);
  const db = publicDatabase();
  if (!db) return null;
  const { data, error } = await db.from("products").select("*").eq("status", "published").is("deleted_at", null).eq("slug", slug).maybeSingle();
  if (error) throw error;
  return data as Product | null;
}

type AdminProductRow = Pick<Product, "id" | "slug" | "code" | "name" | "category" | "status" | "image_url" | "updated_at" | "deleted_at">;

export async function productsForAdmin(filters: { category: string; status: string; search: string; offset: number; limit: number }): Promise<AdminProductRow[]> {
  const session = await requireAdmin();
  const { category, status, search, offset, limit } = filters;
  const term = dupeKey(search);
  if (session.demo) return demoListProducts(false).filter(item => !item.deleted_at && (!category || category === item.category) &&
    (!status || status === item.status) && dupeKey(`${item.name} ${item.code}`).includes(term)).slice(offset, offset + limit);
  const { data, error } = await session.db.rpc("og_admin_product_page", {
    p_category: category || null, p_status: status || null, p_term: term, p_offset: offset, p_limit: limit,
  });
  if (error) throw error;
  const rows = data as AdminProductRow[];
  if (!rows.length) return rows;
  const { data: extras } = await session.db.from("products").select("id,slug,image_url").in("id", rows.map((row) => row.id));
  const byId = new Map((extras ?? []).map((entry) => [String(entry.id), entry]));
  return rows.map((row) => {
    const extra = byId.get(row.id);
    return { ...row, slug: extra?.slug ?? row.slug ?? "", image_url: extra?.image_url ?? row.image_url ?? null };
  });
}

export async function productsCountForAdmin(filters: { category: string; status: string; search: string }) {
  const session = await requireAdmin();
  const { category, status, search } = filters;
  const term = dupeKey(search);
  if (session.demo) {
    return demoListProducts(false).filter(item => !item.deleted_at && (!category || category === item.category) &&
      (!status || status === item.status) && dupeKey(`${item.name} ${item.code}`).includes(term)).length;
  }
  if (!term) {
    let query = session.db.from("products").select("id", { count: "exact", head: true }).is("deleted_at", null);
    if (category) query = query.eq("category", category);
    if (status) query = query.eq("status", status);
    const { count, error } = await query;
    if (!error && typeof count === "number") return count;
  }
  return null;
}

export async function updateProductStatus(id: string, status: ProductStatus, updatedAt: string) {
  const session = await requireAdmin();
  if (session.demo) return demoUpdateProductStatus(id, status, updatedAt);
  const { data, error } = await session.db.from("products")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id).eq("updated_at", updatedAt).is("deleted_at", null).select("id").maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function publishAllDraftProducts() {
  const session = await requireAdmin();
  if (session.demo) return demoPublishAllDraftProducts();
  const { data, error } = await session.db.from("products")
    .update({ status: "published", updated_at: new Date().toISOString() })
    .eq("status", "draft").is("deleted_at", null).select("id");
  if (error) throw error;
  return data?.length ?? 0;
}

export async function importProductMatches(codes: string[]): Promise<Pick<Product, "code" | "deleted_at">[]> {
  const session = await requireAdmin();
  if (session.demo) return demoListProducts(false).filter(item => codes.includes(item.code));
  const batches = [];
  for (let start = 0; start < codes.length; start += 75) {
    batches.push(session.db.from("products").select("code,deleted_at").in("code", codes.slice(start, start + 75)));
  }
  const results = await Promise.all(batches);
  return results.flatMap(({ data, error }) => {
    if (error) throw error;
    return data;
  });
}

export async function productForAdmin(id: string) {
  const session = await requireAdmin();
  if (session.demo) return demoProduct("id", id);
  const { data, error } = await session.db.from("products").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as Product | null;
}

export async function deleteProduct(id: string, updatedAt: string) {
  const session = await requireAdmin();
  let deleted: ProductImageRefRow | null = null;
  if (session.demo) {
    const existing = demoProduct("id", id);
    if (!demoDeleteProduct(id, updatedAt)) return false;
    if (existing && existing.updated_at === updatedAt) deleted = existing;
  } else {
    const { data, error } = await session.db.from("products").delete().eq("id", id).eq("updated_at", updatedAt)
      .is("deleted_at", null).select("id,image_url,images").maybeSingle();
    if (error) throw error;
    if (!data) return false;
    deleted = data;
  }
  await cleanupUnusedProductImages(session, deleted, null);
  return true;
}

export async function saveProduct(input: ProductInput & Pick<Product, "featured_rank">, status: ProductStatus, existing: Product | null,
  pictures: { previous: ProductImage | null; view: ProductImageView; file: File | null }[]) {
  const session = await requireAdmin();
  const prepared = await Promise.all(pictures.map(async ({ file, ...picture }) => ({
    ...picture, upload: file ? await imageFile(file) : null,
  })));
  const uploaded: string[] = [];
  const images: ProductImage[] = [];
  const storage = session.demo ? null : session.db.storage.from(bucket);
  const nextImageRefs: ProductImageRefRow = { image_url: null, images };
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

    nextImageRefs.image_url = images[0]?.url ?? null;
    const changes = { ...input, status, image_url: nextImageRefs.image_url, images };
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
      await cleanupOrphanedManagedFiles(session, uploaded);
    }
    throw error;
  }

  if (existing) {
    await cleanupUnusedProductImages(session, existing, nextImageRefs);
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
  if (error?.code === "23505") return false;
  if (error) throw error;
  return true;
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

export async function leadsPageForAdmin({ status, search = "", page = 1, size = 25 }: {
  status?: LeadStatus; search?: string; page?: number; size?: number;
}) {
  const session = await requireAdmin();
  const safeSize = Math.max(1, Math.min(size, 50));
  const safePage = Math.max(1, Math.floor(page));
  const queryText = search.trim().slice(0, 120);
  if (session.demo) {
    const term = dupeKey(queryText);
    const filtered = demoLeads(status).filter((lead) =>
      !term || dupeKey(`${lead.name} ${lead.phone} ${lead.product_label || ""} ${lead.message || ""}`).includes(term),
    );
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / safeSize));
    const current = Math.min(safePage, totalPages);
    const offset = (current - 1) * safeSize;
    return { items: filtered.slice(offset, offset + safeSize), total, page: current, totalPages };
  }
  const offset = (safePage - 1) * safeSize;
  let request = session.db.from("leads").select("*", { count: "exact" }).order("created_at", { ascending: false });
  if (status) request = request.eq("status", status);
  if (queryText) {
    const safeLike = queryText.replace(/[%_,()]/g, " ").trim();
    if (safeLike) {
      const pattern = `%${safeLike}%`;
      request = request.or(`name.ilike.${pattern},phone.ilike.${pattern},product_label.ilike.${pattern},message.ilike.${pattern}`);
    }
  }
  const { data, count, error } = await request.range(offset, offset + safeSize - 1);
  if (error) throw error;
  const total = count ?? data.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  return { items: data as Lead[], total, page: Math.min(safePage, totalPages), totalPages };
}

export async function leadForAdmin(id: string) {
  const session = await requireAdmin();
  if (session.demo) return demoLead(id);
  const { data, error } = await session.db.from("leads").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as Lead | null;
}

export async function updateLead(id: string, status?: LeadStatus, notes?: string) {
  const session = await requireAdmin();
  if (session.demo) return demoUpdateLead(id, status, notes);
  const patch = { ...(status !== undefined && { status }), ...(notes !== undefined && { notes }) };
  const { error } = await session.db.from("leads").update(patch).eq("id", id).select("id").single();
  if (error) throw error;
}

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
