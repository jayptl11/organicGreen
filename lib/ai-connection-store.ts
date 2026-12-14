import { randomUUID } from "node:crypto";
import type { AIConfiguration } from "./ai-config";
import type { AIConnection, StoredConnection } from "./ai-connections";
import { localAIStore, localAITransaction, writeAISettings, type StoredAISettings } from "./ai-store";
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

export async function editAIConnection(id: string, revision: number, label: string, encrypted: string | null, actor: string) {
  if (localDemo()) {
    localConnections();
    return localAITransaction(db => {
      const updated = db.prepare(`update ${table} set label=?,encrypted_key=coalesce(?,encrypted_key),revision=revision+1 where id=? and revision=?`)
        .run(label, encrypted, id, revision).changes;
      if (updated && encrypted) {
        const row = db.prepare("select content from settings where id=1").get();
        const config = row ? JSON.parse(String(row.content)) as StoredAISettings : null;
        if (config?.connection_id === id) db.prepare("update settings set content=? where id=1")
          .run(JSON.stringify({ ...config, revision: config.revision + 1, encrypted_key: encrypted }));
      }
      return Boolean(updated);
    });
  }
  const { data, error } = await serviceDatabase().rpc("og_ai_update_connection",
    { p_id: id, p_revision: revision, p_label: label, p_encrypted: encrypted, p_actor: actor });
  if (error) throw error;
  return data === true;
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
