import { createHash } from "node:crypto";
import { localAIStore } from "./ai-store";
import { localDemo, supabaseConnection } from "./config";
import { serviceDatabase } from "./supabase";
import { demoLeads } from "./local-store";

function local() {
  const db = localAIStore();
  db.exec(
    "create table if not exists chat_events(id text primary key,session_key text,kind text,rating integer,created_at text)",
  );
  return db;
}
const sessionKey = (token: string) => createHash("sha256").update(token).digest("hex");

export async function recordChatEvent(token: string, kind: string, id: string, missed = false) {
  const key = sessionKey(token);
  if (missed) kind += ":missing";
  if (localDemo()) {
    local()
      .prepare("insert or ignore into chat_events(id,session_key,kind,created_at) values(?,?,?,?)")
      .run(id, key, kind, new Date().toISOString());
  } else if (supabaseConnection()) {
    const { error } = await serviceDatabase().from("og_chat_events").insert({ id, session_key: key, kind });
    if (error) throw error;
  }
}

export async function rateChat(token: string, id: string, value: boolean) {
  const key = sessionKey(token);
  if (localDemo())
    return Boolean(
      local()
        .prepare("update chat_events set rating=? where id=? and session_key=? and kind<>'open'")
        .run(Number(value), id, key).changes,
    );
  const { data, error } = await serviceDatabase()
    .from("og_chat_events")
    .update({ rating: value })
    .eq("id", id)
    .eq("session_key", key)
    .neq("kind", "open")
    .select("id")
    .maybeSingle();
  return Boolean(data && !error);
}

export async function chatMetrics() {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  if (!localDemo()) {
    const { data, error } = await serviceDatabase().rpc("og_chat_metrics", { since_at: since });
    if (error) throw error;
    return data as Record<string, number>;
  }
  const leads = demoLeads().filter((l) => l.from_chat && l.created_at >= since);
  const events = local().prepare("select kind,rating from chat_events where created_at>=?").all(since);
  const count = (kind: string) => events.filter((e) => e.kind === kind).length;
  return {
    opened: count("open"),
    asked: events.length - count("open"),
    product: count("product") + count("product:missing"),
    price: count("price") + count("price:missing"),
    missing: events.filter((e) => String(e.kind).endsWith("missing")).length,
    positive: events.filter((e) => e.rating === 1).length,
    negative: events.filter((e) => e.rating === 0).length,
    leads: leads.length,
    contacted: leads.filter((l) => ["contacted", "won"].includes(l.status)).length,
    won: leads.filter((l) => l.status === "won").length,
  };
}
