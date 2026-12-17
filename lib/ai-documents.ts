import { randomUUID } from "node:crypto";
import type { AIDocument } from "./ai-config";
import { localAIStore } from "./ai-store";
import { aiSearchTokens, chatKey, hasPhrase } from "./ai-chat-query";
import { localDemo, supabaseConnection } from "./config";
import { serviceDatabase } from "./supabase";

type Passage = { excerpt: string; terms: string[] };
type SearchResult = Pick<Passage, "excerpt"> & { title: string };
const fields = "id,title,file_name,enabled,created_at";
function documentPassages(title: string, text: string) {
  const passages: Passage[] = [];
  const titleTerms = aiSearchTokens(title);
  let start = 0;
  while (start < text.length) {
    const limit = Math.min(start + 1400, text.length);
    const boundary = text.slice(start, limit).search(/\s\S{0,80}$/);
    const end = limit < text.length && boundary >= 1200 ? start + boundary : limit;
    const excerpt = text.slice(start, end).trim();
    passages.push({ excerpt, terms: [...new Set([...titleTerms, ...aiSearchTokens(excerpt)])] });
    if (end === text.length) break;
    start = end - 160;
  }
  return passages;
}

function missingDocuments(code?: string) {
  return code === "42P01" || code === "PGRST205";
}

export async function listAIDocuments(): Promise<AIDocument[] | null> {
  if (localDemo()) {
    return publicDocumentFlags().prepare(`select ${fields}, id in (select id from og_public_ai_documents) as allow_public_posts
      from documents order by created_at desc`).all().map(row => ({
      id: String(row.id), title: String(row.title), file_name: String(row.file_name), created_at: String(row.created_at),
      enabled: Boolean(row.enabled), allow_public_posts: Boolean(row.allow_public_posts),
    }));
  }
  if (!supabaseConnection() || !process.env.SUPABASE_SECRET_KEY) return null;
  const table = serviceDatabase().from("og_ai_documents");
  let { data, error } = await table.select(`${fields},allow_public_posts`).order("created_at", { ascending: false });
  if (error?.code === "42703") {
    const legacy = await table.select(fields).order("created_at", { ascending: false });
    if (legacy.error) throw legacy.error;
    return legacy.data;
  }
  if (missingDocuments(error?.code)) return null;
  if (error) throw error;
  return data;
}

function publicDocumentFlags() {
  const db = localAIStore();
  db.exec("create table if not exists og_public_ai_documents(id text primary key)");
  return db;
}

export async function setAIDocumentPublishing(id: string, enabled: boolean) {
  if (localDemo()) {
    const db = publicDocumentFlags();
    if (!db.prepare("select 1 from documents where id=?").get(id)) return false;
    if (enabled) db.prepare("insert or ignore into og_public_ai_documents values(?)").run(id);
    else db.prepare("delete from og_public_ai_documents where id=?").run(id);
    return true;
  }
  const { data, error } = await serviceDatabase().from("og_ai_documents").update({ allow_public_posts: enabled }).eq("id", id).select("id").maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function publicWritingExcerpts(subject: string): Promise<SearchResult[]> {
  const terms = new Set(aiSearchTokens(subject));
  const fields = "title,passages";
  const db = localDemo() ? publicDocumentFlags() : null;
  let docs: { title: string; passages: Passage[] | string }[];
  if (db) docs = db.prepare(`select ${fields} from documents where enabled=1 and id in (select id from og_public_ai_documents) limit 40`).all() as typeof docs;
  else {
    const { data, error } = await serviceDatabase().from("og_ai_documents").select(fields).eq("enabled", true).eq("allow_public_posts", true).limit(40);
    if (error) throw error;
    docs = data as typeof docs;
  }
  return docs.flatMap(({ title, passages }) => {
    const values = typeof passages === "string" ? JSON.parse(passages) as Passage[] : passages;
    return values.map(({ excerpt, terms: keywords }) =>
      ({ title, excerpt, score: keywords.filter(word => terms.has(word)).length }));
  }).filter(({ score }) => score >= 2).sort((a, b) => b.score - a.score).slice(0, 4);
}

export async function addAIDocument(title: string, fileName: string, content: string, admin: string, id: string = randomUUID()) {
  const passages = documentPassages(title, content);
  if (localDemo()) {
    localAIStore().prepare("insert into documents (id,title,file_name,created_at,created_by,passages) values(?,?,?,?,?,?)")
      .run(id, title, fileName, new Date().toISOString(), admin, JSON.stringify(passages));
    return;
  }
  const { error } = await serviceDatabase().from("og_ai_documents").upsert(
    { id, title, file_name: fileName, passages, created_by: admin }, { onConflict: "id", ignoreDuplicates: true },
  );
  if (error) throw error;
}

export async function changeAIDocument(id: string, intent: "enable" | "disable" | "delete") {
  if (localDemo()) {
    const db = localAIStore();
    const result = intent === "delete" ? db.prepare("delete from documents where id=?").run(id)
      : db.prepare("update documents set enabled=? where id=?").run(Number(intent === "enable"), id);
    return Boolean(result.changes);
  }
  const table = serviceDatabase().from("og_ai_documents");
  const change = intent === "delete" ? table.delete() : table.update({ enabled: intent === "enable" });
  const { data, error } = await change.eq("id", id).select("id").maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function findAIDocumentExcerpts(query: Set<string>, question: string, codes: string[]): Promise<SearchResult[]> {
  const terms = [...query].slice(0, 50);
  const key = chatKey(question);
  const codeKeys = codes.map(chatKey);
  if (!terms.length && !codeKeys.length) return [];
  if (localDemo()) {
    const rows = localAIStore().prepare("select title,passages from documents where enabled=1 order by created_at desc").all();
    return rows.flatMap((row) => {
      const title = String(row.title);
      const named = hasPhrase(key, chatKey(title));
      const matches = (JSON.parse(String(row.passages)) as Passage[]).flatMap(({ excerpt, terms: passageTerms }) => {
        const lexical = terms.filter((word) => passageTerms.includes(word)).length;
        const code = codeKeys.some((value) => hasPhrase(chatKey(excerpt), value) || hasPhrase(chatKey(title), value));
        return named || code || lexical >= 2 ? [{ excerpt, score: lexical + (named ? 30 : 0) + (code ? 50 : 0) }] : [];
      });
      const best = matches.sort((a, b) => b.score - a.score)[0];
      return best ? [{ title, ...best }] : [];
    }).sort((a, b) => b.score - a.score).slice(0, 3).map(({ title, excerpt }) => ({ title, excerpt }));
  }
  const { data, error } = await serviceDatabase().rpc("og_ai_find_chat_excerpts", { p_terms: terms, p_question: key, p_codes: codeKeys });
  if (missingDocuments(error?.code) || error?.code === "PGRST202" || error?.code === "42883") return [];
  if (error) throw error;
  return data as SearchResult[];
}
