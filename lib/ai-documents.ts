import { randomUUID } from "node:crypto";
import type { AIDocument } from "./ai-config";
import { localAIStore } from "./ai-store";
import { chatKey, hasPhrase } from "./ai-chat-query";
import { localDemo, supabaseConnection } from "./config";
import { serviceDatabase } from "./supabase";

type Passage = { excerpt: string; terms: string[] };
type SearchResult = Pick<Passage, "excerpt"> & { title: string };
const fields = "id,title,file_name,enabled,created_at";
const stopWords = new Set(["cua", "cho", "toi", "ban", "minh", "ve", "voi", "the", "nao", "duoc", "gi", "va", "la", "co", "mot", "bao", "nhieu",
  "nay", "hien", "tai", "can", "nen", "dung", "loai", "con", "san", "pham", "thuc", "an", "muon", "giup", "nha", "noi"]);

export function aiSearchTokens(text: string) {
  return chatKey(text).split(/[^a-z0-9]+/g).filter((word) => word.length > 1 && !stopWords.has(word));
}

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
    return (localAIStore().prepare(`select ${fields} from documents order by created_at desc`).all() as (Omit<AIDocument, "enabled"> & { enabled: number })[])
      .map((row) => ({ ...row, enabled: Boolean(row.enabled) }));
  }
  if (!supabaseConnection() || !process.env.SUPABASE_SECRET_KEY) return null;
  const { data, error } = await serviceDatabase().from("og_ai_documents").select(fields).order("created_at", { ascending: false });
  if (missingDocuments(error?.code)) return null;
  if (error) throw error;
  return data;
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
    const selectedTerms = new Set(terms);
    const rows = localAIStore().prepare("select title,passages from documents where enabled=1 order by created_at desc").all();
    return rows.flatMap((row) => {
      const title = String(row.title);
      const named = hasPhrase(key, chatKey(title));
      const matches = (JSON.parse(String(row.passages)) as Passage[]).flatMap(({ excerpt, terms }) => {
        const lexical = terms.filter((word) => selectedTerms.has(word)).length;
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
