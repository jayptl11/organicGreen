import { afterEach, it, expect, vi } from "vitest";
import { groupedUnanswered, localAIStore, countUnanswered, unansweredGroupKey } from "@/lib/ai-store";
vi.mock("node:sqlite", async (original) => {
  const sqlite = await original<typeof import("node:sqlite")>();
  return {
    ...sqlite,
    DatabaseSync: class extends sqlite.DatabaseSync {
      constructor() {
        super(":memory:");
      }
    },
  };
});
afterEach(() => vi.unstubAllEnvs());
it("groups questions before pagination and keeps data when changing filters", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("OG_LOCAL_DEMO", "1");
  vi.stubEnv("OG_DEMO_SESSION_SECRET", "demo");
  const insert = localAIStore().prepare("insert into unanswered(question,reason,created_at) values(?,?,?)");
  const yesterday = new Date(Date.now() - 86400000).toISOString();
  for (let i = 0; i < 60; i++) insert.run(i % 2 ? "giá 1101S" : "1101S giá bao nhiêu?", "missing_data", yesterday);
  const all = { query: "", reason: "", after: "" };
  expect(await groupedUnanswered({ ...all, after: new Date().toISOString() }, 1, 20)).toHaveLength(0);
  expect(await countUnanswered()).toBe(60);
  expect((await groupedUnanswered(all, 1, 20))[0].count).toBe(60);
  expect(unansweredGroupKey("Gà 10 ngày", "missing_data")).not.toBe(
    unansweredGroupKey("Gà 10 kg", "missing_data"),
  );
});
