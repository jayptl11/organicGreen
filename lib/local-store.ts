import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { demoProducts } from "./seed";
import type { Lead, LeadInput, LeadStatus, Product, ProductInput, ProductStatus } from "./catalog";
import { productSlug } from "./validation";
import { randomUUID } from "node:crypto";

const directory = join(process.cwd(), ".local");
const globalStore = globalThis as typeof globalThis & { organicGreenDemo?: DatabaseSync };

export function demoUploadPath(filename: string) {
  return join(directory, "uploads", filename);
}

function store() {
  if (globalStore.organicGreenDemo) return globalStore.organicGreenDemo;
  mkdirSync(join(directory, "uploads"), { recursive: true });
  const db = new DatabaseSync(join(directory, "acceptance.sqlite"));
  db.exec(`
    pragma busy_timeout = 5000;
    pragma journal_mode = WAL;
    create table if not exists products (
      id text primary key, code text not null unique, slug text not null unique, name text not null,
      category text not null, animal text, stage text, group_name text, summary text, details text,
      image_url text, status text not null, updated_at text not null
    );
    create table if not exists leads (
      id text primary key, submission_id text not null unique, name text not null, phone text not null,
      product_id text, product_label text, message text, status text not null, created_at text not null
    );
    create table if not exists demo_initialized (done integer primary key);
  `);
  db.exec("begin immediate");
  try {
    if (!db.prepare("select done from demo_initialized").get()) {
      const insert = db.prepare(`insert into products
        (id, code, slug, name, category, animal, stage, group_name, summary, details, image_url, status, updated_at)
        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      for (const p of demoProducts) {
        insert.run(p.id, p.code, p.slug, p.name, p.category, p.animal, p.stage, p.group_name, p.summary, p.details, p.image_url, p.status, p.updated_at);
      }
      db.exec("insert into demo_initialized values (1)");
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

export function demoListProducts(publishedOnly: boolean) {
  const where = publishedOnly ? "where status = 'published'" : "";
  return store().prepare("select * from products " + where + " order by code").all() as unknown as Product[];
}

export function demoProduct(key: "id" | "slug", value: string, publishedOnly = false) {
  const where = publishedOnly ? " and status = 'published'" : "";
  const row = store().prepare("select * from products where " + key + " = ?" + where).get(value);
  return row ? { ...row } as unknown as Product : null;
}

export function demoSaveProduct(input: ProductInput & { status: ProductStatus; image_url: string | null }, id?: string) {
  const values: SQLInputValue[] = [
    input.name, input.category, input.animal, input.stage, input.group_name,
    input.summary, input.details, input.image_url, input.status, new Date().toISOString(),
  ];
  if (id) {
    const result = store().prepare(`update products set name = ?, category = ?, animal = ?, stage = ?, group_name = ?,
      summary = ?, details = ?, image_url = ?, status = ?, updated_at = ? where id = ?`).run(...values, id);
    if (!result.changes) throw new Error("Product not found.");
  } else {
    store().prepare(`insert into products
      (name, category, animal, stage, group_name, summary, details, image_url, status, updated_at, id, code, slug)
      values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(...values, randomUUID(), input.code, productSlug(input.code));
  }
}

export function demoImportProducts(rows: ProductInput[]) {
  const db = store();
  db.exec("begin immediate");
  try {
    const byCode = db.prepare("select * from products where code = ?");
    for (const row of rows) {
      const existing = byCode.get(row.code) as unknown as Product | undefined;
      demoSaveProduct({
        ...row,
        animal: row.animal ?? existing?.animal ?? null,
        stage: row.animal && row.animal !== existing?.animal ? row.stage : row.stage ?? existing?.stage ?? null,
        group_name: row.group_name ?? existing?.group_name ?? null,
        summary: row.summary ?? existing?.summary ?? null,
        details: row.details ?? existing?.details ?? null,
        image_url: existing?.image_url ?? null,
        status: existing?.status ?? "draft",
      }, existing?.id);
    }
    db.exec("commit");
    return rows.length;
  } catch (error) {
    db.exec("rollback");
    throw error;
  }
}

export function demoAddLead(input: LeadInput, submission: string) {
  store().prepare(`insert into leads (id, submission_id, name, phone, product_id, product_label, message, status, created_at)
    values (?, ?, ?, ?, ?, ?, ?, 'new', ?) on conflict (submission_id) do nothing`).run(
    randomUUID(), submission, input.name, input.phone, input.product_id, input.product_label, input.message, new Date().toISOString(),
  );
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

export function demoUpdateLead(id: string, status: LeadStatus) {
  const result = store().prepare("update leads set status = ? where id = ?").run(status, id);
  if (!result.changes) throw new Error("Lead not found.");
}
