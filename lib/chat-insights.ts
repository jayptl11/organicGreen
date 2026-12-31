import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { localDemo, supabaseConnection } from "./config";
import { serviceDatabase } from "./supabase";
import { localAIStore } from "./ai-store";
import { demoLeads } from "./local-store";
import type { AIUsage } from "./ai-provider";

type Kind = "open" | "ask" | "form" | "view" | "zalo" | "messenger" | "phone" | "submit" | "model";
type Info = {
  codes?: string[];
  intent?: string;
  ms?: number;
  provider?: string;
  model?: string;
  scope?: "guest" | "preview" | "faq";
  failed?: boolean;
  input?: number;
  output?: number;
  actual?: number;
  estimate?: number;
  rateSource?: string;
};
type Row = { id: string; kind: Kind; visit?: string | null; info: Info; created_at: string };
function sqlite() {
  const db = localAIStore();
  db.exec(
    "create table if not exists chat_insights(id text primary key, visit text, kind text, info text,created_at text);create index if not exists recent_insights on chat_insights(created_at)",
  );
  return db;
}
export function background(work: () => Promise<void>) {
  const task = async () => {
    try {
      await work();
    } catch {
      console.warn("chat_insights_failed");
    }
  };
  try {
    after(task);
  } catch {
    void task();
  }
}
export async function track(kind: Kind, visit?: string, info: Info = {}, id: string = randomUUID()) {
  if (!visit && kind !== "model") return;
  if (localDemo()) {
    sqlite()
      .prepare("insert or ignore into chat_insights values(?,?,?,?,?)")
      .run(id, visit ?? null, kind, JSON.stringify(info), new Date().toISOString());
  } else if (supabaseConnection()) {
    const { error } = await serviceDatabase().from("og_chat_insights").insert({ id, visit, kind, info });
    if (error && error.code !== "23505") throw error;
  }
}

function amount(n?: number) {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : undefined;
}
export function usageInfo(usage: AIUsage = {}, router = false): Info {
  return {
    input: amount(usage.prompt_tokens ?? usage.input_tokens ?? usage.promptTokenCount),
    output: amount(
      usage.completion_tokens ??
        usage.output_tokens ??
        (usage.candidatesTokenCount === undefined
          ? undefined
          : usage.candidatesTokenCount + (usage.thoughtsTokenCount ?? 0)),
    ),
    actual: router ? amount(usage.cost) : undefined,
  };
}

type Rate = { input_usd: number; output_usd: number; source: string };
export function estimate(info: Info, rate: Rate) {
  if (
    info.actual != null ||
    info.input == null ||
    info.output == null ||
    amount(rate.input_usd) == null ||
    amount(rate.output_usd) == null
  )
    return;
  info.estimate = (info.input * rate.input_usd + info.output * rate.output_usd) / 1_000_000;
  info.rateSource = rate.source;
}

async function rateFor(provider: string, model: string, at: string): Promise<Rate | undefined> {
  if (localDemo() || !supabaseConnection()) return;
  const { data } = await serviceDatabase()
    .from("og_chat_prices")
    .select("input_usd,output_usd,source")
    .eq("provider", provider)
    .eq("model", model)
    .lte("effective_from", at)
    .or("effective_to.is.null,effective_to.gt." + at)
    .order("effective_from", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (data) return data;
  if (provider !== "openrouter") return;
  const response = await fetch("https://openrouter.ai/api/v1/models", {
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) return;
  const list = (await response.json()) as {
    data: { id: string; pricing: { prompt: string; completion: string } }[];
  };
  const price = list.data.find((item) => item.id === model)?.pricing;
  if (price?.prompt && price.completion)
    return {
      input_usd: Number(price.prompt) * 1e6,
      output_usd: Number(price.completion) * 1e6,
      source: "OpenRouter /models · " + at.slice(0, 10),
    };
}

export async function measureModel<T>(
  provider: string,
  model: string,
  scope: Info["scope"],
  call: (onUsage: (u?: AIUsage) => void) => Promise<T>,
) {
  const start = Date.now();
  let usage: AIUsage | undefined,
    failed = true;
  try {
    const result = await call((u) => {
      usage = u;
    });
    failed = false;
    return result;
  } finally {
    const info: Info = {
      provider,
      model,
      scope,
      failed,
      ms: Date.now() - start,
      ...usageInfo(usage, provider === "openrouter"),
    };
    background(async () => {
      if (info.actual == null && info.input != null && info.output != null) {
        const rate = await rateFor(provider, model, new Date(start).toISOString()).catch(() => undefined);
        if (rate) estimate(info, rate);
      }
      await track("model", undefined, info);
    });
  }
}

export function summarize(rows: Row[], leads: Map<string, string>) {
  const visits = new Set(rows.filter((r) => r.kind === "open").map((r) => r.visit));
  const stages = {
    ask: new Set(),
    form: new Set(),
    submit: new Set(),
    direct: new Set(),
    contacted: new Set(),
    won: new Set(),
  };
  const products = new Map<string, { ask: number; view: number; form: number; submit: number }>();
  const intents = new Map<string, number>();
  const formIntents = new Map<string, number>();
  const byIntent = new Map<string, Set<string>>();
  const byProduct = new Map<string, Set<string>>();
  const converted = new Map<string, Set<string>>();
  function include(target: Map<string, Set<string>>, group: string, visit: string) {
    if (!target.has(group)) target.set(group, new Set());
    target.get(group)!.add(visit);
  }
  const clicks = { zalo: 0, messenger: 0, phone: 0 };
  const models = new Map<
    string,
    {
      calls: number;
      errors: number;
      elapsed: number;
      input: number;
      output: number;
      tokensKnown: number;
      actual: number;
      estimate: number;
      unknown: number;
      estimated: number;
      sources: Set<string>;
    }
  >();
  let asks = 0,
    ms = 0;
  for (const { kind, visit, info, id } of rows) {
    if (kind === "model") {
      const key = [info.provider, info.model, info.scope].join(" / ");
      const m = models.get(key) ?? {
        calls: 0,
        errors: 0,
        elapsed: 0,
        input: 0,
        output: 0,
        tokensKnown: 0,
        actual: 0,
        estimate: 0,
        unknown: 0,
        estimated: 0,
        sources: new Set<string>(),
      };
      m.calls++;
      m.errors += Number(!!info.failed);
      m.elapsed += info.ms ?? 0;
      m.input += info.input ?? 0;
      m.output += info.output ?? 0;
      if (info.input != null && info.output != null) m.tokensKnown++;
      if (info.actual != null) m.actual += info.actual;
      else if (info.estimate != null) {
        m.estimate += info.estimate;
        m.estimated++;
        if (info.rateSource) m.sources.add(info.rateSource);
      } else m.unknown++;
      models.set(key, m);
      continue;
    }
    if (!visit || !visits.has(visit) || kind === "open") continue;
    if (kind === "phone" || kind === "zalo" || kind === "messenger") {
      clicks[kind]++;
      continue;
    }
    if (kind !== "view") stages[kind].add(visit);
    if (kind === "form" && info.intent) formIntents.set(info.intent, (formIntents.get(info.intent) ?? 0) + 1);
    if (kind === "ask" || (kind === "form" && info.intent)) include(byIntent, info.intent || "other", visit);
    if (kind === "ask") {
      asks++;
      ms += info.ms ?? 0;
      const key = info.intent || "other";
      intents.set(key, (intents.get(key) ?? 0) + 1);
    }
    if (kind === "submit") {
      if (!stages.ask.has(visit)) stages.direct.add(visit);
      const status = leads.get(id);
      if (status === "contacted" || status === "won") stages.contacted.add(visit);
      if (status === "won") stages.won.add(visit);
    }
    for (const code of new Set(info.codes)) {
      const p = products.get(code) ?? { ask: 0, view: 0, form: 0, submit: 0 };
      include(byProduct, code, visit);
      if (kind === "submit") include(converted, code, visit);
      p[kind]++;
      products.set(code, p);
    }
  }
  const intentConversions = Array.from(byIntent, ([key, v]) => ({
    key,
    total: v.size,
    sent: [...v].filter((id) => stages.submit.has(id)).length,
  }));
  const productConversions = new Map(
    Array.from(byProduct, ([code, v]) => [code, { total: v.size, sent: converted.get(code)?.size ?? 0 }]),
  );
  return {
    opens: visits.size,
    stages,
    clicks,
    products,
    intents,
    formIntents,
    models,
    asks,
    ms,
    intentConversions,
    productConversions,
    abandoned: [...stages.form].filter((id) => !stages.submit.has(id)).length,
  };
}
export async function insights(days: number) {
  const since = new Date(
    (Math.floor((Date.now() + 25200000) / 86400000) - days + 1) * 86400000 - 25200000,
  ).toISOString();
  if (localDemo()) {
    const rows = sqlite()
      .prepare("select * from chat_insights where created_at>=? order by created_at,rowid")
      .all(since);
    return summarize(
      rows.map((row) => ({ ...row, info: JSON.parse(String(row.info)) }) as Row),
      new Map(demoLeads().map((l) => [(l as typeof l & { submission_id: string }).submission_id, l.status])),
    );
  }
  const db = serviceDatabase();
  const rows: Row[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await db
      .from("og_chat_insights")
      .select("id,visit,kind,info,created_at")
      .gte("created_at", since)
      .order("created_at")
      .order("id")
      .range(start, start + 499);
    if (error) throw error;
    rows.push(...(data as Row[]));
    if (data.length < 500) break;
  }
  const ids = rows.filter((r) => r.kind === "submit").map((r) => r.id);
  const leads = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 80) {
    const { data, error } = await db
      .from("leads")
      .select("submission_id,status")
      .in("submission_id", ids.slice(i, i + 80))
      .eq("from_chat", true);
    if (error) throw error;
    for (const item of data) leads.set(item.submission_id, item.status);
  }
  return summarize(rows, leads);
}
