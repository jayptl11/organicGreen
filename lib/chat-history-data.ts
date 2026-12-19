import { requireAdmin, adminSession } from "./auth";
import { authenticatedDatabase, authenticatedUser, serviceDatabase } from "./supabase";
import { partnerSession } from "./community-auth";
import { localDemo } from "./config";
import { localAIStore, localAITransaction } from "./ai-store";
import type { ChatConversation } from "./ai-chat-conversation";
import type { ChatHistorySession } from "./chat-history";
import { chatContactAllowlist, maskChatIdentifiers, maskChatSecrets } from "./chat-privacy";
import { cleanChatMessage, type ChatDisplayMessage } from "./chat-tab-storage";
import { readSiteContact } from "./site-content-data";
import { randomUUID } from "node:crypto";

export type AdminChatSession = ChatHistorySession & { user_id: string; displayName?: string };
export type SavedChatTurn = { id: number; question: string; reply: ChatDisplayMessage; created_at: string };
export const ownerHistoryPageSize = 12;
const sessionFields = "id,title,updated_at,user_id";
const turnFields = "id,question,reply,created_at";

type NewTurn = { question: string; reply: ChatDisplayMessage; context?: ChatConversation };

async function readPublicContacts() {
  try { return chatContactAllowlist(await readSiteContact()); }
  catch { return undefined; }
}

async function cleanSavedTurns(rows: SavedChatTurn[]) {
  if (!rows.length) return rows;
  const contacts = await readPublicContacts();
  return rows.map(row => ({ ...row, question: maskChatIdentifiers(row.question), reply: cleanChatMessage(row.reply, contacts) }));
}

export async function chatHistoryOwner(request: Request) {
  const cookies = request.headers.get("cookie") ?? "";
  if (localDemo()) {
    if (/(?:^|;\s*)og_demo_partner=/.test(cookies)) {
      const partner = await partnerSession();
      if (partner) return partner.user_id;
    }
    if (/(?:^|;\s*)og_demo_session=/.test(cookies)) return (await adminSession())?.userId ?? null;
    return null;
  }
  if (!/(?:^|;\s*)sb-[\w.-]+-auth-token(?:\.\d+)?=/.test(cookies)) return null;
  return (await authenticatedUser())?.id ?? null;
}

function demoStore() {
  const db = localAIStore();
  db.exec(`create table if not exists chat_sessions(id text primary key, user_id text not null, title text not null, updated_at text not null);
    create table if not exists chat_history_turns(id integer primary key, session_id text not null, question text not null,
      reply text not null, context text, created_at text not null);`);
  return db;
}

function readLocalTurn(row: Record<string, unknown>) {
  return { id: Number(row.id), question: String(row.question), reply: JSON.parse(String(row.reply)) as ChatDisplayMessage, created_at: String(row.created_at) };
}

async function historyDatabase(owner: string | null) {
  if (!owner) await requireAdmin();
  const db = await authenticatedDatabase();
  if (!db) throw new Error("Chat history session unavailable");
  return db;
}

export async function listChatSessions(owner: string | null, page: number, size: number, filter?: { query: string; after: string }) {
  if (!owner) await requireAdmin();
  const offset = (page - 1) * size;
  if (localDemo()) {
    const db = demoStore();
    const term = filter?.query ?? "";
    const rows = db.prepare(`select s.id,s.title,s.updated_at,s.user_id from chat_sessions s
      where (? is null or s.user_id=?) and (?='' or s.updated_at>=?)
        and (?='' or instr(lower(s.title),lower(?))>0 or instr(lower(s.user_id),lower(?))=1
          or exists (select 1 from chat_history_turns t where t.session_id=s.id and instr(lower(t.question),lower(?))>0))
      order by s.updated_at desc,s.id limit ? offset ?`).all(owner, owner, filter?.after ?? "", filter?.after ?? "", term, term, term, term, size + 1, offset);
    return { sessions: rows.slice(0, size).map(row => ({ ...row }) as AdminChatSession), hasMore: rows.length > size };
  }
  const db = await historyDatabase(owner);
  let query = db.from("og_chat_sessions").select(sessionFields);
  if (owner) query = query.eq("user_id", owner);
  const { data, error } = !owner && (filter?.query || filter?.after)
    ? await db.rpc("og_search_admin_chat_sessions", { p_query: filter.query, p_after: filter.after || null, p_offset: offset, p_limit: size + 1 })
    : await query.order("updated_at", { ascending: false }).order("id").range(offset, offset + size);
  if (error) throw error;
  const sessions = data.slice(0, size) as AdminChatSession[];
  if (!owner && sessions.length) {
    const owners = [...new Set(sessions.map(({ user_id }) => user_id))];
    const { data: partners } = await db.from("community_partners").select("user_id,display_name").in("user_id", owners);
    const names = new Map(partners?.map(({ user_id, display_name }) => [user_id, display_name]));
    for (const session of sessions) session.displayName = names.get(session.user_id);
  }
  return { sessions, hasMore: data.length > size };
}

export async function readChatSession(owner: string | null, id: string): Promise<AdminChatSession | null> {
  if (!owner) await requireAdmin();
  if (localDemo()) {
    const row = demoStore().prepare(`select ${sessionFields} from chat_sessions where id=?${owner ? " and user_id=?" : ""}`)
      .get(id, ...(owner ? [owner] : []));
    return row ? { ...row } as AdminChatSession : null;
  }
  const db = await historyDatabase(owner);
  let query = db.from("og_chat_sessions").select(sessionFields).eq("id", id);
  if (owner) query = query.eq("user_id", owner);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data;
}

export async function readChatTurns(owner: string | null, id: string, limit: number, before?: number) {
  const session = await readChatSession(owner, id);
  if (!session) return null;
  let rows: SavedChatTurn[];
  if (localDemo()) {
    rows = demoStore().prepare(`select ${turnFields} from chat_history_turns where session_id=?${before ? " and id < ?" : ""} order by id desc limit ?`)
      .all(id, ...(before ? [before] : []), limit + 1).map(readLocalTurn);
  } else {
    const db = await historyDatabase(owner);
    let query = db.from("og_chat_history_turns").select(turnFields).eq("session_id", id);
    if (before) query = query.lt("id", before);
    const { data, error } = await query.order("id", { ascending: false }).limit(limit + 1);
    if (error) throw error;
    rows = data as SavedChatTurn[];
  }
  const page = rows.slice(0, limit).reverse();
  const turns = owner ? await cleanSavedTurns(page) : page.map(row => ({ ...row, question: maskChatSecrets(row.question),
    reply: { ...row.reply, content: maskChatSecrets(row.reply.content) } }));
  return { session, turns, before: rows.length > limit ? turns[0].id : undefined };
}

export async function readChatForReply(owner: string, id: string) {
  if (!await readChatSession(owner, id)) return null;
  if (localDemo()) {
    const rows = demoStore().prepare(`select ${turnFields}, context from chat_history_turns where session_id=? order by id desc limit 5`).all(id);
    const context = rows[0]?.context ? JSON.parse(String(rows[0].context)) as ChatConversation : undefined;
    return { turns: await cleanSavedTurns(rows.map(readLocalTurn).reverse()), context };
  }
  const db = await historyDatabase(owner);
  const { data, error } = await db.from("og_chat_history_turns").select(`${turnFields},context`).eq("session_id", id)
    .order("id", { ascending: false }).limit(5);
  if (error) throw error;
  return { turns: await cleanSavedTurns([...data].reverse() as SavedChatTurn[]), context: (data[0]?.context ?? undefined) as ChatConversation | undefined };
}

export async function saveChatTurn(owner: string, id: string | undefined, turn: NewTurn): Promise<string> {
  const question = maskChatSecrets(turn.question).trim().slice(0, 1000) || "[thông tin riêng]";
  const title = maskChatIdentifiers(question).replace(/\s+/g, " ").slice(0, 160);
  const content = maskChatSecrets(turn.reply.content).slice(0, 1800);
  const reply = { ...cleanChatMessage({ ...turn.reply, content, proof: undefined }, await readPublicContacts()), content };
  if (localDemo()) {
    demoStore();
    return localAITransaction(db => {
      const now = new Date().toISOString();
      const sessionId = id ?? randomUUID();
      if (!id) db.prepare("insert into chat_sessions values (?,?,?,?)").run(sessionId, owner, title, now);
      else if (!db.prepare("update chat_sessions set updated_at=? where id=? and user_id=?").run(now, id, owner).changes) {
        throw new Error("Chat session not available");
      }
      db.prepare("insert into chat_history_turns(session_id,question,reply,context,created_at) values (?,?,?,?,?)")
        .run(sessionId, question, JSON.stringify(reply), turn.context ? JSON.stringify(turn.context) : null, now);
      return sessionId;
    });
  }
  const { data, error } = await serviceDatabase().rpc("og_append_chat_history", { p_user: owner, p_session: id ?? null,
    p_title: title, p_question: question, p_reply: reply, p_context: turn.context ?? null });
  if (error || typeof data !== "string") throw error ?? new Error("Missing saved chat session");
  return data;
}
