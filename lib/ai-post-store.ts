import { randomUUID } from "node:crypto";
import { fluxModel } from "./ai-connections";
import { aiPostSchedules, mainAIPostSlot, scheduleMatchesDate, vietnamDate, type AIPostRun, type AIPostSchedule, type AIPostSettings } from "./ai-post-config";
import { localAIStore, localAITransaction } from "./ai-store";
import { localSaveGeneratedPost } from "./community-local";
import type { PostContent } from "./community";
import { localDemo } from "./config";
import { serviceDatabase } from "./supabase";

const configTable = "og_ai_post_settings";
const runsTable = "og_ai_post_runs";
const localRunsSchema = `create table if not exists ${runsTable}(run_date text not null,post_id text not null,state text not null,
  attempt text not null,lease_until text not null,subject text,draft text,image_file text,image_size integer,error text,updated_at text not null,
  slot_id text not null default 'main',scheduled_time text,primary key(run_date,slot_id));`;
const defaults: AIPostSettings = { mode: "off", run_time: "08:00", topic: "kinh-nghiem",
  subjects: ["Bảo quản thức ăn chăn nuôi", "Đọc nhãn bao bì", "Chọn thức ăn theo giai đoạn"],
  writer_id: null, writer_model: "", image_id: null, image_model: fluxModel, revision: 1 };

function localPostsAI() {
  const db = localAIStore();
  db.exec(`
    create table if not exists og_ai_post_settings(singleton integer primary key,content text not null);
    ${localRunsSchema}
  `);
  if (!db.prepare(`pragma table_info(${runsTable})`).all().some(column => column.name === "slot_id")) {
    localAITransaction(store => store.exec(`
      alter table ${runsTable} rename to og_ai_post_runs_legacy;
      ${localRunsSchema}
      insert into ${runsTable}(run_date,post_id,state,attempt,lease_until,subject,draft,image_file,image_size,error,updated_at)
        select run_date,post_id,state,attempt,lease_until,subject,draft,image_file,image_size,error,updated_at from og_ai_post_runs_legacy;
      drop table og_ai_post_runs_legacy;
    `));
  }
  db.prepare(`insert or ignore into ${configTable} values(1,?)`).run(JSON.stringify(defaults));
  return db;
}

export async function readAIPostSettings(): Promise<AIPostSettings> {
  if (localDemo()) return JSON.parse(String(localPostsAI().prepare(`select content from ${configTable} where singleton=1`).get()?.content));
  const { data, error } = await serviceDatabase().from(configTable).select("*").eq("singleton", true).single();
  if (error) throw error;
  return data as AIPostSettings;
}

export async function saveAIPostSettings(values: AIPostSettings) {
  if (localDemo()) return Boolean(localPostsAI().prepare(`update ${configTable} set content=? where singleton=1 and json_extract(content,'$.revision')=?`)
    .run(JSON.stringify({ ...values, revision: values.revision + 1 }), values.revision).changes);
  const { data, error } = await serviceDatabase().from(configTable).update({ ...values, revision: values.revision + 1 })
    .eq("singleton", true).eq("revision", values.revision).select("revision").maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function listAIPostRuns(): Promise<AIPostRun[]> {
  if (localDemo()) return localPostsAI().prepare(`select * from ${runsTable} order by run_date desc,updated_at desc limit 30`).all() as unknown as AIPostRun[];
  const { data, error } = await serviceDatabase().from(runsTable).select("*")
    .order("run_date", { ascending: false }).order("updated_at", { ascending: false }).limit(30);
  if (error) throw error;
  return data as AIPostRun[];
}

export async function claimAIPostRun(date: string, retry: boolean, schedule: AIPostSchedule, revision: number) {
  const attempt = randomUUID();
  if (localDemo()) {
    const current = await readAIPostSettings();
    if (date > vietnamDate() || current.revision !== revision || schedule.mode === "off" ||
      (!retry && !scheduleMatchesDate(schedule.recurrence, date))) return null;
    const now = new Date().toISOString();
    return localPostsAI().prepare(`insert into ${runsTable}(run_date,post_id,state,attempt,lease_until,updated_at,slot_id,scheduled_time)
      select ?,?,'running',?,?,?,?,? where ?=0 or exists (select 1 from ${runsTable} where run_date=? and slot_id=?)
      on conflict(run_date,slot_id) do update set state='running',attempt=excluded.attempt,lease_until=excluded.lease_until,error=null,updated_at=excluded.updated_at
      where (state='error' and ?=1) or (state='running' and lease_until<=excluded.updated_at) returning *`)
      .get(date, randomUUID(), attempt, new Date(Date.now() + 240_000).toISOString(), now, schedule.id, schedule.run_time,
        Number(retry), date, schedule.id, Number(retry)) as AIPostRun | undefined ?? null;
  }
  const { data, error } = await serviceDatabase().rpc("og_ai_claim_post_run", {
    p_date: date, p_attempt: attempt, p_retry: retry, p_slot: schedule.id, p_revision: revision,
  });
  if (error) throw error;
  return (data?.[0] ?? null) as AIPostRun | null;
}

export async function updateAIPostRun(job: AIPostRun, patch: Partial<Pick<AIPostRun, "subject" | "draft" | "image_file" | "image_size" | "error" | "state">>) {
  const updated_at = new Date().toISOString();
  if (localDemo()) {
    const fields = Object.entries({ ...patch, updated_at });
    const values = fields.map(([key, value]) => key === "draft" && value ? JSON.stringify(value) : value as string | number | null);
    return Boolean(localPostsAI().prepare(`update ${runsTable} set ${fields.map(([key]) => `${key}=?`).join(",")}
      where run_date=? and attempt=? and state='running'`).run(...values, job.run_date, job.attempt).changes);
  }
  const { data, error } = await serviceDatabase().from(runsTable).update({ ...patch, updated_at })
    .eq("run_date", job.run_date).eq("attempt", job.attempt).eq("state", "running").select("run_date").maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function finishAIPostRun(job: AIPostRun, revision: number, content: PostContent): Promise<"review" | "published" | "stale" | "error"> {
  if (localDemo()) {
    localPostsAI();
    return localAITransaction(db => {
      const slot = job.slot_id ?? mainAIPostSlot;
      const current = db.prepare(`select state,attempt,image_file from ${runsTable} where run_date=? and slot_id=?`).get(job.run_date, slot);
      if (current?.state !== "running" || current.attempt !== job.attempt) return "stale";
      const config = JSON.parse(String(db.prepare(`select content from ${configTable} where singleton=1`).get()?.content)) as AIPostSettings;
      const schedule = aiPostSchedules(config).find(entry => entry.id === slot);
      if (!schedule || schedule.mode === "off" || config.revision !== revision) {
        db.prepare(`update ${runsTable} set state='error',error=?,updated_at=? where run_date=? and slot_id=?`)
          .run("Lịch đã tắt hoặc đổi cấu hình. Có thể thử lại.", new Date().toISOString(), job.run_date, slot);
        return "error";
      }
      if (!current.image_file || content.images[0] !== current.image_file) throw new Error("AI_POST_INVALID");
      const state = schedule.mode === "auto" ? "published" : "review";
      localSaveGeneratedPost(job.post_id, `organic-green-${job.run_date}-${job.post_id.replaceAll("-", "").slice(0, 12)}`, content, state === "published");
      db.prepare(`update ${runsTable} set state=?,error=null,updated_at=? where run_date=? and slot_id=?`).run(state, new Date().toISOString(), job.run_date, slot);
      return state;
    });
  }
  const { data, error } = await serviceDatabase().rpc("og_ai_finish_post_run",
    { p_date: job.run_date, p_attempt: job.attempt, p_revision: revision, p_content: content });
  if (error) throw error;
  return data;
}
