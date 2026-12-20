import type { Topic } from "./community";

export const aiPostModes = { off: "Tắt", review: "Chờ duyệt", auto: "Tự đăng" } as const;
export const mainAIPostSlot = "main";
export const aiPostScheduleLimit = 8;
export const aiPostWeekdays = [[1, "Thứ 2"], [2, "Thứ 3"], [3, "Thứ 4"], [4, "Thứ 5"],
  [5, "Thứ 6"], [6, "Thứ 7"], [0, "Chủ nhật"]] as const;
export type AIPostRecurrence = { kind: "daily" } | { kind: "weekly"; weekdays: number[] } | { kind: "once"; date: string };
const daily = { kind: "daily" } as const;
export type AIPostSchedule = {
  id: string;
  mode: keyof typeof aiPostModes; run_time: string; topic: Topic; subjects: string[];
  recurrence?: AIPostRecurrence;
};
export type AIPostSettings = Omit<AIPostSchedule, "id"> & {
  extra_schedules?: AIPostSchedule[];
  writer_id: string | null; writer_model: string; image_id: string | null; image_model: string; revision: number;
};
export type AIPostDraft = { title: string; body: string; imagePrompt: string; sources: string[] };
export type AIPostRun = {
  run_date: string; subject: string | null; post_id: string; state: "running" | "review" | "published" | "error";
  slot_id?: string; scheduled_time?: string | null;
  attempt: string; lease_until: string; draft: AIPostDraft | string | null; image_file: string | null; image_size: number | null;
  updated_at: string; error: string | null;
};

export function aiPostSchedules(settings: AIPostSettings): AIPostSchedule[] {
  const { mode, run_time, topic, subjects, recurrence } = settings;
  return [{ id: mainAIPostSlot, mode, run_time, topic, subjects, recurrence }, ...(settings.extra_schedules ?? [])];
}

export function parseAIPostRecurrence(value: unknown): AIPostRecurrence | null {
  if (value === undefined) return daily;
  if (!value || typeof value !== "object" || !("kind" in value)) return null;
  if (value.kind === "daily") return daily;
  if (value.kind === "weekly" && "weekdays" in value && Array.isArray(value.weekdays) &&
    value.weekdays.length > 0 && value.weekdays.length <= 7 &&
    value.weekdays.every(day => Number.isInteger(day) && day >= 0 && day < 7)) {
    return { kind: "weekly", weekdays: aiPostWeekdays.map(([day]) => day).filter(day => (value.weekdays as number[]).includes(day)) };
  }
  if (value.kind !== "once" || !("date" in value) || typeof value.date !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value.date)) return null;
  const day = new Date(value.date + "T00:00:00Z");
  return Number.isFinite(+day) && day.toISOString().slice(0, 10) === value.date ? { kind: "once", date: value.date } : null;
}

export function scheduleMatchesDate(recurrence: AIPostSchedule["recurrence"], date: string) {
  if (!recurrence || recurrence.kind === "daily") return true;
  if (recurrence.kind === "once") return recurrence.date === date;
  return recurrence.weekdays.includes(new Date(date + "T00:00:00Z").getUTCDay());
}

export function overlappingAIPostSchedules(left: AIPostSchedule, right: AIPostSchedule) {
  if (left.mode === "off" || right.mode === "off" || left.run_time !== right.run_time) return false;
  const a = left.recurrence ?? daily;
  const b = right.recurrence ?? daily;
  if (a.kind === "once") return scheduleMatchesDate(b, a.date);
  if (b.kind === "once") return scheduleMatchesDate(a, b.date);
  return a.kind === "daily" || b.kind === "daily" || a.weekdays.some(day => b.weekdays.includes(day));
}

export const vietnamDate = (now = new Date()) => new Date(+now + 7 * 3600_000).toISOString().slice(0, 10);
export function isDailyPostDue(time: string, now = new Date()) {
  const hhmm = new Date(+now + 7 * 3600_000).toISOString().slice(11, 16);
  const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  const elapsed = minutes(hhmm) - minutes(time);
  return elapsed >= 0 && elapsed <= 10;
}
