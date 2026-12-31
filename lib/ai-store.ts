import type { ChatGuide } from "./chat-guide";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { defaultAISettings, type AIConfiguration, type AISettingsView, type ReviewAssignment, type ReviewAssignments, type ReviewKind } from "./ai-config";
import { localDemo, supabaseConnection } from "./config";
import { serviceDatabase } from "./supabase";

export type StoredAISettings = AIConfiguration & ReviewAssignments & { chat_guide?: ChatGuide | null; encrypted_key: string; revision: number; connection_id?: string | null };
const localState = globalThis as typeof globalThis & { organicGreenAIStore?: DatabaseSync };

export function localAIStore() {
  if (localState.organicGreenAIStore) return localState.organicGreenAIStore;
  const directory = join(process.cwd(), ".local");
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(join(directory, "ai.sqlite"));
  db.exec(`
    pragma busy_timeout=5000;
    pragma journal_mode=WAL;
    create table if not exists settings(id integer primary key check(id=1), content text not null);
    create table if not exists usage(bucket text not null,window_start integer not null,requests integer not null,primary key(bucket,window_start));
    create table if not exists reviews(subject_kind text not null,subject_id text not null,revision integer not null,
      attempt text not null,config_revision integer not null,provider text not null,model text not null,state text not null,
      verdict text,reason text,auto_applied integer not null default 0,started_at text not null,finished_at text,
      primary key(subject_kind,subject_id,revision));
    create table if not exists documents(id text primary key,title text not null,file_name text not null,
      enabled integer not null default 1,created_at text not null,created_by text not null,passages text not null);
    create table if not exists unanswered(id integer primary key,question text not null,reason text not null,created_at text not null);
  `);
  localState.organicGreenAIStore = db;
  return db;
}

export function localAITransaction<T>(run: (db: DatabaseSync) => T) {
  const db = localAIStore();
  db.exec("begin immediate");
  try {
    const result = run(db);
    db.exec("commit");
    return result;
  } catch (error) {
    db.exec("rollback");
    throw error;
  }
}

function encryptionKey() {
  const key = Buffer.from(process.env.OG_AI_ENCRYPTION_KEY || "", "base64");
  if (key.length !== 32) throw new Error("AI_ENCRYPTION_MISSING");
  return key;
}

export function encryptAIKey(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

export function decryptAIKey(value: string) {
  const [iv, tag, data] = value.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export async function readAISettings(): Promise<StoredAISettings | null> {
  if (localDemo()) {
    const row = localAIStore().prepare("select content from settings where id=1").get();
    return row ? JSON.parse(String(row.content)) as StoredAISettings : null;
  }
  if (!supabaseConnection() || !process.env.SUPABASE_SECRET_KEY) return null;
  const { data, error } = await serviceDatabase().from("og_ai_settings").select("*").eq("singleton", true).maybeSingle();
  if (error?.code === "PGRST205" || error?.code === "42P01") return null;
  if (error) throw error;
  return data as StoredAISettings | null;
}

export function aiKeyDisplay(encrypted: string) {
  if (!encrypted) return {};
  try {
    const key = decryptAIKey(encrypted);
    return key.length >= 8 ? { keySuffix: key.slice(-4) } : {};
  } catch { return { keyUnreadable: true }; }
}

export function aiSettingsView(settings: StoredAISettings | null): AISettingsView {
  if (!settings) return defaultAISettings;
  const { provider, model, base_url, capabilities, chat_enabled, moderation_mode, chat_daily_limit, moderation_daily_limit, revision } = settings;
  return { provider, model, base_url, capabilities, chat_enabled, moderation_mode, chat_daily_limit, moderation_daily_limit, revision,
    connection_id: settings.connection_id, hasKey: Boolean(settings.encrypted_key), ...aiKeyDisplay(settings.encrypted_key),
    post_review: settings.post_review, comment_review: settings.comment_review,
    post_review_connection_id: settings.post_review_connection_id, comment_review_connection_id: settings.comment_review_connection_id };
}

export async function writeAISettings(input: AIConfiguration, encryptedKey: string, revision: number, admin: string, connectionId?: string | null) {
  const updated = { ...input, encrypted_key: encryptedKey, revision: revision + 1,
    ...(connectionId !== undefined ? { connection_id: connectionId } : {}) };
  if (localDemo()) {
    const result = revision === 0
      ? localAIStore().prepare("insert or ignore into settings values(1,?)").run(JSON.stringify(updated))
      : localAIStore().prepare("update settings set content=json_patch(content,?) where id=1 and json_extract(content,'$.revision')=?").run(JSON.stringify(updated), revision);
    if (!result.changes) throw new Error("AI_CONFIG_CHANGED");
  } else {
    const rows = serviceDatabase().from("og_ai_settings");
    const values = { ...updated, updated_by: admin, updated_at: new Date().toISOString() };
    const write = revision === 0 ? rows.insert({ ...values, singleton: true }) : rows.update(values).eq("singleton", true).eq("revision", revision);
    const { data, error } = await write.select("revision").maybeSingle();
    if (error?.code === "23505" || (!error && !data)) throw new Error("AI_CONFIG_CHANGED");
    if (error) throw error;
  }
}

export async function writeAIReviewAssignment(kind: ReviewKind, assignment: ReviewAssignment, connectionId: string | null, revision: number, admin: string, limit?: number) {
  const next = { [`${kind}_review`]: assignment, [`${kind}_review_connection_id`]: connectionId, revision: revision + 1,
    ...(limit === undefined ? {} : { moderation_daily_limit: limit }) };
  if (localDemo()) {
    const result = localAIStore().prepare("update settings set content=json_patch(content,?) where id=1 and json_extract(content,'$.revision')=?")
      .run(JSON.stringify(next), revision);
    if (!result.changes) throw new Error("AI_CONFIG_CHANGED");
    return;
  }
  const { data, error } = await serviceDatabase().from("og_ai_settings")
    .update({ ...next, updated_at: new Date().toISOString(), updated_by: admin }).eq("singleton", true).eq("revision", revision)
    .select("revision").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("AI_CONFIG_CHANGED");
}

export function usageWindows() {
  const seconds = Math.floor(Date.now() / 1000);
  const day = Math.floor((seconds + 25200) / 86400) * 86400 - 25200;
  return { day, session: Math.floor(seconds / 600) * 600 };
}

export function localUsage(db: DatabaseSync, bucket: string, window: number) {
  return Number(db.prepare("select requests from usage where bucket=? and window_start=?").get(bucket, window)?.requests ?? 0);
}

export function localIncrement(db: DatabaseSync, bucket: string, window: number) {
  db.prepare("insert into usage values(?,?,1) on conflict(bucket,window_start) do update set requests=requests+1").run(bucket, window);
}

export async function aiUsageToday() {
  const { day } = usageWindows();
  if (localDemo()) return { chat: localUsage(localAIStore(), "chat", day), moderation: localUsage(localAIStore(), "moderation", day) };
  if (!supabaseConnection() || !process.env.SUPABASE_SECRET_KEY) return { chat: 0, moderation: 0 };
  const { data } = await serviceDatabase().from("og_ai_usage").select("bucket,requests").eq("window_start", day).in("bucket", ["chat", "moderation"]);
  return { chat: Number(data?.find((row) => row.bucket === "chat")?.requests ?? 0), moderation: Number(data?.find((row) => row.bucket === "moderation")?.requests ?? 0) };
}

export async function acceptChatRequest(session: string, ip: string, revision: number) {
  if (localDemo()) {
    const current = await readAISettings();
    if (!current || current.revision !== revision || !current.chat_enabled) return false;
    const { day, session: start } = usageWindows();
    return localAITransaction((db) => {
      if (localUsage(db, session, start) >= 10 || localUsage(db, ip, start) >= 30) return false;
      localIncrement(db, session, start);
      localIncrement(db, ip, start);
      db.prepare("delete from usage where window_start < ?").run(day - 86400 * 7);
      return true;
    });
  }
  const { data, error } = await serviceDatabase().rpc("og_ai_accept_chat", { p_session: session, p_ip: ip, p_revision: revision });
  if (error) throw error;
  return data === true;
}

export async function takeChatModelRequest(revision: number) {
  if (localDemo()) {
    const current = await readAISettings();
    if (!current || current.revision !== revision || !current.chat_enabled) return false;
    const { day } = usageWindows();
    return localAITransaction((db) => {
      if (localUsage(db, "chat", day) >= current.chat_daily_limit) return false;
      localIncrement(db, "chat", day);
      return true;
    });
  }
  const { data, error } = await serviceDatabase().rpc("og_ai_take_model", { p_revision: revision });
  if (error) throw error;
  return data === true;
}

export type UnansweredReason = "missing_data" | "missing_feed" | "bad_evidence" | "invalid_reply" | "unavailable";
type Unanswered = { id: string | number; question: string; reason: UnansweredReason; created_at: string };
const unansweredCutoff = () => new Date(Date.now() - 30 * 86400_000).toISOString();

export async function recordUnanswered(question: string, reason: UnansweredReason) {
  if (localDemo()) {
    const db = localAIStore();
    db.prepare("delete from unanswered where created_at < ?").run(unansweredCutoff());
    db.prepare("insert into unanswered(question,reason,created_at) values(?,?,?)").run(question, reason, new Date().toISOString());
    return;
  }
  const { error } = await serviceDatabase().from("og_ai_unanswered").insert({ question, reason });
  if (error) throw error;
}

export async function listUnanswered({ offset = 0, size = 50, query = "", reason = "", after = "" } = {}): Promise<Unanswered[]> {
  const cutoff = [unansweredCutoff(), after].sort().at(-1)!;
  if (localDemo()) {
    const db = localAIStore();
    db.prepare("delete from unanswered where created_at < ?").run(unansweredCutoff());
    return db.prepare(`select id,question,reason,created_at from unanswered where created_at>=?
      and (?='' or reason=?) and (?='' or instr(lower(question),lower(?))>0)
      order by created_at desc,id desc limit ? offset ?`).all(cutoff, reason, reason, query, query, size, offset) as Unanswered[];
  }
  let request = serviceDatabase().from("og_ai_unanswered").select("id,question,reason,created_at").gte("created_at", cutoff);
  if (reason) request = request.eq("reason", reason);
  if (query) request = request.ilike("question", `%${query.replace(/[\\%_]/g, "\\$&")}%`);
  const { data, error } = await request.order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + size - 1);
  if (error) throw error;
  return data;
}

export async function countUnanswered(){
  if(localDemo())return Number(localAIStore().prepare("select count(*) as n from unanswered where created_at>=?").get(unansweredCutoff())?.n??0);
  const {count,error}=await serviceDatabase().from("og_ai_unanswered").select("id",{count:"exact",head:true}).gte("created_at",unansweredCutoff());
  if(error)throw error;
  return count??0;
}
export async function groupedUnanswered(filter:{query:string;reason:string;after:string},page:number,size:number){
  const groups=new Map<string,Unanswered & {count:number}>();
  for(let offset=0;;offset+=500){
    const rows=await listUnanswered({...filter,offset,size:500});
    for(const row of rows){
      const key=unansweredGroupKey(row.question,row.reason);
      const match=groups.get(key);
      if(match)match.count++;else groups.set(key,{...row,count:1});
    }
    if(rows.length<500)break;
  }
  return [...groups.values()].sort((a,b)=>b.count-a.count||b.created_at.localeCompare(a.created_at)).slice((page-1)*size,page*size+1)
}
export function unansweredGroupKey(question:string,reason:string){
  const text=question.normalize("NFC").toLowerCase()
        .replace(/(?:cho tôi hỏi|cho mình hỏi|làm ơn|xin hỏi|với ạ|nhé)/gu," ")
        .replace(/lợn/gu,"heo").replace(/(bao nhiêu tiền|giá bao nhiêu|bao nhiêu đồng)/gu,"giá")
        .replace(/[^\p{L}\p{N}.,]+/gu," ").replace(/[.,]+$/,"").trim();
  const price = text.match(/^(?:giá |xin giá |giá bán )?([a-z]*\d+[a-z0-9+]*)(?: giá| bao nhiêu| giá bán)?$/u);
  if(price&&text.includes("giá"))return reason+"|giá "+price[1];
  return reason+"|"+(text||question);
}
