import { expect, it } from "vitest";
import { estimate, summarize, usageInfo } from "@/lib/chat-insights";

it("separates measured, estimated and unknown token costs", () => {
  const rate = { input_usd: 2, output_usd: 5, source: "test" };
  const actual = usageInfo({ prompt_tokens: 100, completion_tokens: 100, cost: 0 }, true);
  estimate(actual, rate);
  expect(actual.estimate).toBeUndefined();
  expect(actual.actual).toBe(0);
  const approx = usageInfo({ promptTokenCount: 200, candidatesTokenCount: 110, thoughtsTokenCount: 10 });
  estimate(approx, rate);
  expect(approx.estimate).toBeCloseTo(0.001, 6);
  const missing = usageInfo();
  estimate(missing, rate);
  expect(missing.estimate).toBeUndefined();
});
it("counts visits, taps, repeated model calls and requests independently", () => {
  const rows: Parameters<typeof summarize>[0] = [
    "open",
    "form",
    "submit",
    "phone",
    "ask",
    "ask",
    "model",
    "model",
  ].map((kind, i) => ({
    kind: kind as "open",
    id: String(i),
    visit: "a",
    info: { codes: ["WIN54"], intent: "price" },
    created_at: "",
  }));
  const s = summarize(rows, new Map([["2", "won"]]));
  expect([
    s.opens,
    s.asks,
    s.stages.ask.size,
    s.stages.submit.size,
    s.stages.direct.size,
    s.stages.won.size,
    s.clicks.phone,
  ]).toEqual([1, 2, 1, 1, 1, 1, 1]);
  expect([...s.models.values()][0]).toMatchObject({ calls: 2, unknown: 2 });
  expect(s.products.get("WIN54")?.ask).toBe(2);
  expect(s.productConversions.get("WIN54")).toEqual({ total: 1, sent: 1 });
  expect(s.abandoned).toBe(0);
  expect(s.intentConversions).toEqual([{ key: "price", total: 1, sent: 1 }]);
});
