import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { demoProducts } from "./seed";
import type { Category, Lead, LeadInput, LeadStatus, Product, ProductImage, ProductInput, ProductStatus } from "./catalog";
import { productSlug } from "./validation";
import { randomUUID } from "node:crypto";

const directory = join(process.cwd(), ".local");
const globalStore = globalThis as typeof globalThis & { organicGreenDemo?: DatabaseSync };

export function demoUploadPath(filename: string) {
  return join(directory, "uploads", filename);
}

export function store() {
  if (globalStore.organicGreenDemo) return globalStore.organicGreenDemo;
  mkdirSync(join(directory, "uploads"), { recursive: true });
  const db = new DatabaseSync(join(directory, "acceptance.sqlite"));
  db.exec(`
    pragma busy_timeout = 5000;
    pragma journal_mode = WAL;
    create table if not exists products (
      id text primary key, code text not null unique, slug text not null unique, name text not null,
      category text not null, animal text, stage text, group_name text, summary text, details text,
      image_url text, images text not null default '[]', status text not null, updated_at text not null, deleted_at text
    );
    create table if not exists leads (
      id text primary key, submission_id text not null unique, name text not null, phone text not null,
      product_id text, product_label text, message text, status text not null, created_at text not null
    );
    create table if not exists demo_initialized (done integer primary key);
  `);
  db.exec("begin immediate");
  try {
    const productColumns = db.prepare("pragma table_info(products)").all().map((column) => column.name);
    if (!productColumns.includes("images")) {
      db.exec("alter table products add column images text not null default '[]'");
    }
    if (!productColumns.includes("deleted_at")) db.exec("alter table products add column deleted_at text");
    if (!productColumns.includes("featured_rank")) db.exec("alter table products add column featured_rank integer");
    const leadColumns = db.prepare("pragma table_info(leads)").all().map((column) => column.name);
    if (!leadColumns.includes("from_chat")) db.exec("alter table leads add column from_chat integer default 0");
    if (!leadColumns.includes("chat_session_id")) db.exec("alter table leads add column chat_session_id text");
    if (!leadColumns.includes("notes")) db.exec("alter table leads add column notes text not null default ''");
    if (!db.prepare("select done from demo_initialized where done = 2").get()) {
      const insert = db.prepare(`insert into products
        (id, code, slug, name, category, animal, stage, group_name, summary, details, image_url, status, updated_at)
        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict do nothing`);
      const update = db.prepare(`update products set summary = ?, details = ?, updated_at = ?,
        image_url = case when json_array_length(images) = 0 and (image_url is null or image_url like '/assets/%') then ? else image_url end
        where slug = ? and deleted_at is null`);
      const updatedAt = new Date().toISOString();
      for (const p of demoProducts) {
        insert.run(p.id, p.code, p.slug, p.name, p.category, p.animal, p.stage, p.group_name, p.summary, p.details, p.image_url, p.status, p.updated_at);
        update.run(p.summary, p.details, updatedAt, p.image_url, p.slug);
      }
      db.exec("insert into demo_initialized values (2)");
    }
    db.exec("commit");
  } catch (error) {
    db.exec("rollback");
    db.close();
    throw error;
  }
  globalStore.organicGreenDemo = db;
  return db;
}

function siteContentStore() {
  const db = store();
  db.exec("create table if not exists site_content (section text primary key, content text not null, revision integer not null)");
  return db;
}

export function demoSiteContent() {
  return siteContentStore().prepare("select section, content, revision from site_content").all().map((row) => ({
    section: String(row.section), content: JSON.parse(String(row.content)), revision: Number(row.revision),
  }));
}

export function demoSaveSiteContent(section: string, content: Record<string, string>, revision: number) {
  const db = siteContentStore();
  const saved = revision === 0 ? db.prepare("insert or ignore into site_content values (?, ?, 1)")
    .run(section, JSON.stringify(content)) : db.prepare(
      "update site_content set content = ?, revision = revision + 1 where section = ? and revision = ?",
    ).run(JSON.stringify(content), section, revision);
  return saved.changes === 1;
}

export function demoListProducts(publishedOnly: boolean, category?: Category) {
  const conditions = publishedOnly ? ["status = 'published'", "deleted_at is null"] : [];
  if (category) conditions.push("category = ?");
  const where = conditions.length ? ` where ${conditions.join(" and ")}` : "";
  return store().prepare(`select * from products${where} order by code`).all(...(category ? [category] : [])).map(demoProductRow);
}

function demoProductRow(row: Record<string, unknown>): Product {
  return { ...row, images: JSON.parse(String(row.images)) } as Product;
}

export function demoProduct(key: "id" | "slug", value: string, publishedOnly = false) {
  const where = publishedOnly ? " and status = 'published' and deleted_at is null" : "";
  const row = store().prepare("select * from products where " + key + " = ?" + where).get(value);
  return row ? demoProductRow(row) : null;
}

export function demoReferencedProductImageUrls(urls: readonly string[]): Set<string> {
  const referenced = new Set<string>();
  if (!urls.length) return referenced;
  const check = store().prepare(`
    select 1 from products
    where image_url = ?
       or exists (
         select 1 from json_each(case when json_valid(images) and json_type(images) = 'array' then images else '[]' end)
         where json_extract(value, '$.url') = ?
       )
    limit 1
  `);
  for (const url of urls) {
    if (check.get(url, url)) referenced.add(url);
  }
  return referenced;
}

export function demoSaveProduct(input: ProductInput & { status: ProductStatus; image_url: string | null; images?: ProductImage[]; featured_rank?: number | null },
  existing?: Pick<Product, "id" | "updated_at" | "featured_rank">) {
  const values: SQLInputValue[] = [
    input.name, input.category, input.animal, input.stage, input.group_name,
    input.summary, input.details, input.image_url, JSON.stringify(input.images ?? []), input.status, new Date().toISOString(),
    input.featured_rank === undefined ? existing?.featured_rank ?? null : input.featured_rank,
  ];
  if (existing) {
    const result = store().prepare(`update products set name = ?, category = ?, animal = ?, stage = ?, group_name = ?,
      summary = ?, details = ?, image_url = ?, images = ?, status = ?, updated_at = ?, featured_rank = ? where id = ? and updated_at = ? and deleted_at is null`)
      .run(...values, existing.id, existing.updated_at);
    if (!result.changes) throw new Error("Ảnh hoặc thông tin đã thay đổi. Tải lại trang trước khi lưu.");
  } else {
    store().prepare(`insert into products
      (name, category, animal, stage, group_name, summary, details, image_url, images, status, updated_at, featured_rank, id, code, slug)
      values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(...values, randomUUID(), input.code, productSlug(input.code));
  }
}

export function demoDeleteProduct(id: string, updatedAt: string) {
  const db = store();
  db.exec("begin immediate");
  try {
    const result = db.prepare("delete from products where id = ? and updated_at = ? and deleted_at is null").run(id, updatedAt);
    if (result.changes) db.prepare("update leads set product_id = null where product_id = ?").run(id);
    db.exec("commit");
    return result.changes === 1;
  } catch (error) {
    db.exec("rollback");
    throw error;
  }
}

export function demoImportProducts(rows: ProductInput[]) {
  const db = store();
  db.exec("begin immediate");
  try {
    const byCode = db.prepare("select * from products where code = ?");
    for (const row of rows) {
      const previous = byCode.get(row.code);
      const existing = previous ? demoProductRow(previous) : undefined;
      demoSaveProduct({
        ...row,
        animal: row.animal ?? existing?.animal ?? null,
        stage: row.animal && row.animal !== existing?.animal ? row.stage : row.stage ?? existing?.stage ?? null,
        group_name: row.group_name ?? existing?.group_name ?? null,
        summary: row.summary ?? existing?.summary ?? null,
        details: row.details ?? existing?.details ?? null,
        image_url: existing?.image_url ?? null,
        images: existing?.images,
        status: existing?.status ?? "draft",
      }, existing);
    }
    db.exec("commit");
    return rows.length;
  } catch (error) {
    db.exec("rollback");
    throw error;
  }
}

export function demoAddLead(input: LeadInput, submission: string) {
  const result = store().prepare(`insert into leads (id, submission_id, name, phone, product_id, product_label, message, status, created_at, from_chat, chat_session_id)
    values (?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?) on conflict (submission_id) do nothing`).run(
    randomUUID(), submission, input.name, input.phone, input.product_id, input.product_label, input.message, new Date().toISOString(), Number(Boolean(input.from_chat)),input.chat_session_id ?? null,
  );
  return Number(result.changes) > 0;
}

export function demoLeads(status?: LeadStatus) {
  const db = store();
  const rows = status
    ? db.prepare("select * from leads where status = ? order by created_at desc").all(status)
    : db.prepare("select * from leads order by created_at desc").all();
  return rows as unknown as Lead[];
}

export function demoLead(id: string) {
  const row = store().prepare("select * from leads where id = ?").get(id);
  return row ? { ...row } as unknown as Lead : null;
}

export function demoUpdateProductStatus(id: string, status: ProductStatus, updatedAt: string) {
  const result = store().prepare("update products set status = ?, updated_at = ? where id = ? and updated_at = ? and deleted_at is null")
    .run(status, new Date().toISOString(), id, updatedAt);
  return result.changes === 1;
}

export function demoPublishAllDraftProducts() {
  const result = store().prepare("update products set status = 'published', updated_at = ? where status = 'draft' and deleted_at is null")
    .run(new Date().toISOString());
  return Number(result.changes);
}

export function demoUpdateLead(id: string, status?: LeadStatus, notes?: string) {
  const result = store().prepare("update leads set status = coalesce(?, status), notes = coalesce(?, notes) where id = ?")
    .run(status ?? null, notes ?? null, id);
  if (!result.changes) throw new Error("Lead not found.");
}
