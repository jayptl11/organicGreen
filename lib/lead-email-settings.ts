import { localDemo, supabaseConnection } from "./config";
import { store } from "./local-store";
import { serviceDatabase } from "./supabase";

export function isLeadEmail(value: string) {
  return value.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);
}

function demoSettings() {
  const db = store();
  db.exec("create table if not exists lead_email_settings (singleton integer primary key check (singleton=1), recipient text)");
  return db;
}

export async function readLeadEmailRecipients(): Promise<string[]> {
  let row: { recipient: string | null } | undefined | null;
  if (localDemo()) {
    const saved = demoSettings().prepare("select recipient from lead_email_settings where singleton=1").get();
    if (saved) row = { recipient: typeof saved.recipient === "string" ? saved.recipient : null };
  } else if (supabaseConnection() && process.env.SUPABASE_SECRET_KEY) {
    const { data, error } = await serviceDatabase().from("og_lead_email_settings").select("recipient").eq("singleton", true).maybeSingle();
    if (error && error.code !== "PGRST205" && error.code !== "42P01") throw error;
    row = data;
  }
  if (row) return row.recipient && isLeadEmail(row.recipient) ? [row.recipient] : [];
  return (process.env.OG_LEAD_NOTIFY_EMAIL ?? "").split(/[,;]+/).map(entry => entry.trim()).filter(isLeadEmail).slice(0, 5);
}

export async function saveLeadEmailRecipient(recipient: string | null) {
  if (localDemo()) {
    demoSettings().prepare("insert into lead_email_settings values(1,?) on conflict (singleton) do update set recipient=excluded.recipient").run(recipient);
    return;
  }
  const { error } = await serviceDatabase().from("og_lead_email_settings").upsert({ singleton: true, recipient });
  if (error) throw error;
}
