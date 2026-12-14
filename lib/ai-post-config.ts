import type { Topic } from "./community";

export const aiPostModes = { off: "Tắt", review: "Chờ duyệt", auto: "Tự đăng" } as const;
export type AIPostSettings = {
  mode: keyof typeof aiPostModes; run_time: string; topic: Topic; subjects: string[];
  writer_id: string | null; writer_model: string; image_id: string | null; image_model: string; revision: number;
};
export type AIPostDraft = { title: string; body: string; imagePrompt: string; sources: string[] };
export type AIPostRun = {
  run_date: string; subject: string | null; post_id: string; state: "running" | "review" | "published" | "error";
  attempt: string; lease_until: string; draft: AIPostDraft | string | null; image_file: string | null; image_size: number | null;
  updated_at: string; error: string | null;
};

export const vietnamDate = (now = new Date()) => new Date(+now + 7 * 3600_000).toISOString().slice(0, 10);
export function isDailyPostDue(time: string, now = new Date()) {
  const hhmm = new Date(+now + 7 * 3600_000).toISOString().slice(11, 16);
  const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  const elapsed = minutes(hhmm) - minutes(time);
  return elapsed >= 0 && elapsed <= 10;
}
