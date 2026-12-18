import { randomUUID } from "node:crypto";
import type { AIConfiguration } from "./ai-config";
import type { AIConnection, AIConnectionView, StoredConnection } from "./ai-connections";
import { aiKeyDisplay, localAIStore, localAITransaction, writeAISettings, type StoredAISettings } from "./ai-store";
import { localDemo } from "./config";
import { serviceDatabase } from "./supabase";

const table = "og_ai_connections";
const publicFields = "id,label,provider,base_url,account_id,revision";

function localConnections() {
  const db = localAIStore();
  db.exec(`create table if not exists og_ai_connections(id text primary key,label text not null,provider text not null,
    base_url text not null,account_id text not null,encrypted_key text not null,revision integer not null default 1)`);
  return db;
}

export async function listAIConnections(): Promise<AIConnection[]> {
  if (localDemo()) return localConnections().prepare(`select ${publicFields} from ${table} order by label,id`).all()
    .map(row => ({ ...row }) as AIConnection);
  const { data, error } = await serviceDatabase().from(table).select(publicFields).order("label");
  if (error) throw error;
  return data as AIConnection[];
}

export async function listAIConnectionViews(): Promise<AIConnectionView[]> {
  const fields = `${publicFields},encrypted_key`;
  const rows = localDemo() ? { data: localConnections().prepare(`select ${fields} from ${table} order by label,id`).all(), error: null }
    : await serviceDatabase().from(table).select(fields).order("label");
  if (rows.error) throw rows.error;
  return (rows.data as StoredConnection[]).map(({ encrypted_key, ...connection }) => ({ ...connection,
    hasKey: Boolean(encrypted_key), ...aiKeyDisplay(encrypted_key) }));
}

export async function readAIConnection(id: string): Promise<StoredConnection | null> {
  const fields = `${publicFields},encrypted_key`;
  if (localDemo()) return localConnections().prepare(`select ${fields} from ${table} where id=?`).get(id) as StoredConnection | undefined ?? null;
  const { data, error } = await serviceDatabase().from(table).select(fields).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as StoredConnection | null;
}

export async function insertAIConnection(values: Omit<StoredConnection, "id" | "revision">) {
  const id = randomUUID();
  if (localDemo()) {
    localConnections().prepare(`insert into ${table}(id,label,provider,base_url,account_id,encrypted_key) values(?,?,?,?,?,?)`)
      .run(id, values.label, values.provider, values.base_url, values.account_id, values.encrypted_key);
    return id;
  }
  const { error } = await serviceDatabase().from(table).insert({ id, ...values });
  if (error) throw error;
  return id;
}

export async function editAIConnection(
  id: string, revision: number, label: string, encrypted: string | null, actor: string,
  extra?: { account_id?: string; base_url?: string },
) {
  const accountId = extra?.account_id ?? "";
  const baseUrl = extra?.base_url ?? "";
  if (localDemo()) {
    localConnections();
    return localAITransaction(db => {
      const existing = db.prepare(`select provider,base_url,account_id from ${table} where id=? and revision=?`).get(id, revision) as
        { provider: string; base_url: string; account_id: string } | undefined;
      if (!existing) return false;
      const nextAccount = existing.provider === "cloudflare" ? (accountId || existing.account_id) : "";
      const nextBase = existing.provider === "compatible" ? (baseUrl || existing.base_url) : "";
      const updated = db.prepare(`update ${table} set label=?,encrypted_key=coalesce(?,encrypted_key),account_id=?,base_url=?,revision=revision+1 where id=? and revision=?`)
        .run(label, encrypted, nextAccount, nextBase, id, revision).changes;
      if (updated && (encrypted || nextBase !== existing.base_url)) {
        const row = db.prepare("select content from settings where id=1").get();
        const config = row ? JSON.parse(String(row.content)) as StoredAISettings : null;
        if (config?.connection_id === id) db.prepare("update settings set content=? where id=1")
          .run(JSON.stringify({ ...config, revision: config.revision + 1, ...(encrypted ? { encrypted_key: encrypted } : {}),
            ...(config.provider === "compatible" ? { base_url: nextBase } : {}) }));
      }
      return Boolean(updated);
    });
  }
  const db = serviceDatabase();
  const v2 = await db.rpc("og_ai_update_connection_v2", {
    p_id: id, p_revision: revision, p_label: label, p_encrypted: encrypted,
    p_account_id: accountId, p_base_url: baseUrl, p_actor: actor,
  });
  if (!v2.error) return v2.data === true;
  if (v2.error.code !== "PGRST202") throw v2.error;
  const { data, error } = await db.rpc("og_ai_update_connection",
    { p_id: id, p_revision: revision, p_label: label, p_encrypted: encrypted, p_actor: actor });
  if (error) throw error;
  return data === true;
}

export async function deleteAIConnection(id: string): Promise<"deleted" | "in_use" | "missing"> {
  if (localDemo()) {
    localConnections();
    return localAITransaction(db => {
      const settingsRow = db.prepare("select content from settings where id=1").get();
      const chatSettings = settingsRow ? JSON.parse(String(settingsRow.content)) as StoredAISettings : null;
      if (chatSettings?.connection_id === id || chatSettings?.post_review_connection_id === id || chatSettings?.comment_review_connection_id === id) return "in_use";
      const postTable = db.prepare("select name from sqlite_master where type='table' and name='og_ai_post_settings'").get();
      if (postTable) {
        const postRow = db.prepare("select writer_id,image_id from og_ai_post_settings where id=1").get() as
          { writer_id?: string | null; image_id?: string | null } | undefined;
        if (postRow?.writer_id === id || postRow?.image_id === id) return "in_use";
      }
      const removed = db.prepare(`delete from ${table} where id=?`).run(id).changes;
      return removed ? "deleted" : "missing";
    });
  }
  const db = serviceDatabase();
  const { data, error } = await db.rpc("og_ai_delete_connection", { p_id: id });
  if (error?.code === "23503") return "in_use";
  if (error) throw error;
  return data === "deleted" || data === "in_use" ? data : "missing";
}

export async function assignChatConnection(connection: StoredConnection, values: AIConfiguration, revision: number, actor: string) {
  if (localDemo()) {
    const current = await readAIConnection(connection.id);
    if (current?.revision !== connection.revision) throw new Error("AI_CONFIG_CHANGED");
    await writeAISettings(values, current.encrypted_key, revision, actor, current.id);
  } else {
    const { data, error } = await serviceDatabase().rpc("og_ai_bind_chat", {
      p_id: connection.id, p_connection_revision: connection.revision, p_revision: revision, p_config: values, p_actor: actor,
    });
    if (error) throw error;
    if (!data) throw new Error("AI_CONFIG_CHANGED");
  }
}
