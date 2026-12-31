import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { renderToReadableStream } from "react-dom/server";
import AIPostAdminPage from "@/app/quan-tri/(noi-bo)/bai-viet-ai/page";
import { generateCommunityImage, loadProviderModels, connectionError } from "@/lib/ai-connection-provider";
import { fluxModel, openRouterBaseURL } from "@/lib/ai-connections";
import { isDailyPostDue, overlappingAIPostSchedules, parseAIPostRecurrence, scheduleMatchesDate, vietnamDate,
  type AIPostRun, type AIPostSchedule, type AIPostSettings } from "@/lib/ai-post-config";
import { parseWritingDraft, nextPostSubject } from "@/lib/ai-post-generation";
import { readAIConnection } from "@/lib/ai-connection-store";
import { claimAIPostRun, finishAIPostRun, listAIPostRuns, readAIPostSettings, updateAIPostRun } from "@/lib/ai-post-store";
import { askAI } from "@/lib/ai-provider";
import { uploadGeneratedCommunityImage } from "@/lib/community-data";
import { runAIPost } from "@/lib/ai-post-runner";
import { POST } from "@/app/api/cron/ai-community/route";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/data", () => ({ listProducts: async () => [] }));
vi.mock("@/lib/site-content-data", () => ({ readSections: async () => ({
  "about-hero": { values: { description: "Organic Green cung cấp thức ăn chăn nuôi." } },
  "about-story": { values: { description: "Organic Green đồng hành cùng người chăn nuôi." } },
}) }));
vi.mock("@/lib/ai-documents", () => ({ publicWritingExcerpts: async () => [] }));
vi.mock("@/lib/ai-store", () => ({ decryptAIKey: () => "fixture-key", readAISettings: async () => ({
  provider: "deepseek", model: "deepseek-flash", base_url: "", encrypted_key: "ciphertext",
}) }));
vi.mock("@/lib/ai-connection-store", () => ({ readAIConnection: vi.fn() }));
vi.mock("@/lib/community-data", () => ({ uploadGeneratedCommunityImage: vi.fn(), discardGeneratedCommunityImage: vi.fn() }));
vi.mock("@/lib/ai-post-store", () => ({
  claimAIPostRun: vi.fn(), finishAIPostRun: vi.fn(), listAIPostRuns: vi.fn(), readAIPostSettings: vi.fn(), updateAIPostRun: vi.fn(),
}));
vi.mock("@/lib/ai-provider", async original => ({ ...await original<typeof import("@/lib/ai-provider")>(), askAI: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/components/ai-post-settings", () => ({ AIPostRetry: () => null }));

const cloud = { provider: "cloudflare" as const, base_url: "", account_id: "a".repeat(32) };
const router = { provider: "compatible" as const, base_url: openRouterBaseURL, account_id: "" };
const source = { id: "1", title: "Giới thiệu Organic Green", text: "Organic Green cung cấp thức ăn chăn nuôi." };
const modelReply = {
  title: "Tìm thức ăn chăn nuôi cùng Organic Green", body: "Organic Green cung cấp thức ăn chăn nuôi. Bạn có thể tham khảo danh mục sản phẩm của Organic Green.",
  imagePrompt: "Clean farm feed warehouse in Vietnam, editorial photo, no labels", evidence: [{ id: "1", quote: source.text }],
};
const config: AIPostSettings = {
  mode: "auto", run_time: "08:00", topic: "kinh-nghiem", revision: 1, subjects: ["Tìm thức ăn chăn nuôi"],
  writer_id: null, writer_model: "", image_id: "image", image_model: fluxModel,
};
const job: AIPostRun = {
  run_date: "2026-12-14", state: "running", post_id: "post", attempt: "attempt", subject: null, draft: null,
  image_file: null, image_size: null, error: null, lease_until: "", updated_at: "",
};
const photo = async () => sharp({ create: { width: 8, height: 8, channels: 3, background: "#556644" } }).png().toBuffer();

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("AI post provider integration", () => {
  it("lists OpenRouter text models and supported image models from their own catalogues", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ data: [
      { id: "google/gemini-3.1-flash-lite", architecture: { input_modalities: ["text", "image"], output_modalities: ["text"] } },
      { id: "google/gemini-3.1-flash-lite-image", architecture: { output_modalities: ["image", "text"] } },
    ] })).mockResolvedValueOnce(Response.json({ data: [
      { id: "google/gemini-3.1-flash-lite-image", name: "Nano Banana 2 Lite" },
      { id: "unintegrated/image" },
    ] }));
    vi.stubGlobal("fetch", fetcher);
    await expect(loadProviderModels(router, "token")).resolves.toEqual([
      { id: "google/gemini-3.1-flash-lite", name: "google/gemini-3.1-flash-lite", text: true, image: false, vision: true },
      { id: "google/gemini-3.1-flash-lite-image", name: "Nano Banana 2 Lite", text: false, image: true },
    ]);
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([`${openRouterBaseURL}/models`, `${openRouterBaseURL}/images/models`]);
  });

  it("calls the OpenRouter image endpoint and keeps other compatible endpoints isolated", async () => {
    const model = "openai/gpt-image-2.5-flare";
    const fetcher = vi.fn().mockResolvedValue(Response.json({ data: [{ b64_json: (await photo()).toString("base64") }] }));
    vi.stubGlobal("fetch", fetcher);
    const image = await generateCommunityImage(router, "token", model, "A farm supply room");
    expect(fetcher.mock.calls[0][0]).toBe(`${openRouterBaseURL}/images`);
    expect(new Headers(fetcher.mock.calls[0][1].headers).get("authorization")).toBe("Bearer token");
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ model, prompt: "A farm supply room", aspect_ratio: "1:1" });
    expect(image.type).toBe("image/jpeg");
    await expect(generateCommunityImage({ ...router, base_url: "https://example.test/v1" }, "token", model, "A farm supply room"))
      .rejects.toThrow("AI_IMAGE_MODEL");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("lists only implemented Cloudflare image models and follows catalogue pagination", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ success: true, result_info: { total_pages: 2 }, result: [
      { name: "@cf/black-forest-labs/flux-2-klein-9b" },
    ] })).mockResolvedValueOnce(Response.json({ success: true, result_info: { total_pages: 2 }, result: [{ id: "catalog-uuid", name: fluxModel }] }));
    vi.stubGlobal("fetch", fetcher);
    await expect(loadProviderModels(cloud, "token")).resolves.toEqual([{ id: fluxModel, name: fluxModel, image: true, text: false }]);
    expect(fetcher.mock.calls[1][0]).toContain("page=2");
    expect(new Headers(fetcher.mock.calls[0][1].headers).get("authorization")).toBe("Bearer token");
  });

  it("calls FLUX as multipart with one 1024-square image and decodes and re-encodes its response", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ success: true, result: { image: (await photo()).toString("base64") } }));
    vi.stubGlobal("fetch", fetcher);
    const image = await generateCommunityImage(cloud, "token", fluxModel, "A farm supply room");
    expect(fetcher.mock.calls[0][0]).toContain(`/ai/run/${fluxModel}`);
    const data = fetcher.mock.calls[0][1].body as FormData;
    expect([data.get("width"), data.get("height"), data.get("prompt")]).toEqual(["1024", "1024", "A farm supply room"]);
    expect(image.type).toBe("image/jpeg");
    expect(image.size).toBeLessThanOrEqual(2 * 1024 * 1024);
  });

  it.each([[401, 0, /không hợp lệ/], [403, 5018, /thiếu quyền/], [429, 3036, /hết Neurons/], [429, 3040, /quá tải/]])(
    "distinguishes Cloudflare HTTP %d and code %d", async (status, code, message) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ errors: [{ code }] }, { status })));
      await expect(generateCommunityImage(cloud, "token", fluxModel, "A farm supply room").catch(connectionError)).resolves.toMatch(message);
    });

  it("rejects an invalid image and a model without an image adapter", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ success: true, result: { image: "bm90LWFuLWltYWdl" } }));
    vi.stubGlobal("fetch", fetcher);
    await expect(generateCommunityImage(cloud, "token", fluxModel, "A farm supply room")).rejects.toThrow("AI_IMAGE_OUTPUT");
    await expect(generateCommunityImage(cloud, "token", "@cf/other/model", "A farm supply room")).rejects.toThrow("AI_IMAGE_MODEL");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("daily Community publication", () => {
  function fixture(state: AIPostRun = job) {
    vi.mocked(readAIPostSettings).mockResolvedValue(config);
    vi.mocked(claimAIPostRun).mockResolvedValue(state);
    vi.mocked(listAIPostRuns).mockResolvedValue([]);
    vi.mocked(readAIConnection).mockResolvedValue({ ...cloud, id: "image", label: "Cloudflare", encrypted_key: "ciphertext", revision: 1 });
    vi.mocked(updateAIPostRun).mockResolvedValue(true);
    vi.mocked(askAI).mockResolvedValue(JSON.stringify(modelReply));
    vi.mocked(uploadGeneratedCommunityImage).mockResolvedValue({ filename: "cover.jpg", size: 120 });
    vi.mocked(finishAIPostRun).mockResolvedValue("published");
  }

  it("writes once, saves text before requesting the image, and publishes an attributed post", async () => {
    fixture();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ result: { image: (await photo()).toString("base64") } })));
    await expect(runAIPost(job.run_date, true)).resolves.toBe("published");
    expect(askAI).toHaveBeenCalledTimes(1);
    expect(updateAIPostRun).toHaveBeenNthCalledWith(1, job, { subject: config.subjects[0] });
    expect(vi.mocked(updateAIPostRun).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(askAI).mock.invocationCallOrder[0]);
    const textSave = vi.mocked(updateAIPostRun).mock.calls[1][1];
    expect(textSave.draft).toMatchObject({ title: modelReply.title });
    expect(vi.mocked(updateAIPostRun).mock.invocationCallOrder[1]).toBeLessThan(vi.mocked(fetch).mock.invocationCallOrder[0]);
    expect(finishAIPostRun).toHaveBeenCalledWith(job, config.revision, expect.objectContaining({
      images: ["cover.jpg"], ai_generated: true, title: modelReply.title,
    }));
  });

  it("rewrites once with the same sources and the specific validation failure, then publishes once", async () => {
    fixture();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T01:00:00Z"));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ result: { image: (await photo()).toString("base64") } })));
    vi.mocked(askAI).mockResolvedValueOnce(JSON.stringify({ ...modelReply, body: modelReply.body + " Có 54 loại." }));
    await expect(runAIPost()).resolves.toBe("published");
    expect(askAI).toHaveBeenCalledTimes(2);
    const [initial, revised] = vi.mocked(askAI).mock.calls.map(([, , input]) => JSON.parse(input.messages[0].content));
    expect(revised).toMatchObject({ subject: initial.subject, sources: initial.sources,
      repair: { reason: expect.stringContaining("54"), previousDraft: expect.stringContaining("54 loại") } });
    expect(uploadGeneratedCommunityImage).toHaveBeenCalledTimes(1);
    expect(finishAIPostRun).toHaveBeenCalledTimes(1);
    expect(finishAIPostRun).toHaveBeenCalledWith(job, config.revision, expect.objectContaining({ body: modelReply.body }));
  });

  it("keeps the subject and reports both failures without saving, illustrating or publishing a rejected draft", async () => {
    fixture();
    vi.mocked(askAI)
      .mockResolvedValueOnce(JSON.stringify({ ...modelReply, evidence: [] }))
      .mockResolvedValueOnce(JSON.stringify({ ...modelReply, evidence: [{ id: "1", quote: "Đoạn này không nằm trong nguồn." }] }));
    await expect(runAIPost(job.run_date, true)).resolves.toBe("error");
    expect(askAI).toHaveBeenCalledTimes(2);
    expect(updateAIPostRun).toHaveBeenNthCalledWith(1, job, { subject: config.subjects[0] });
    expect(updateAIPostRun).toHaveBeenLastCalledWith(job, { state: "error",
      error: expect.stringMatching(/Bản đầu: .*chưa dẫn đoạn trích.*\nLần viết lại: .*không khớp nguyên văn nguồn số 1/) });
    expect(vi.mocked(updateAIPostRun).mock.calls.some(([, patch]) => patch.draft)).toBe(false);
    expect(readAIConnection).not.toHaveBeenCalled();
    expect(finishAIPostRun).not.toHaveBeenCalled();
    const run = { ...job, updated_at: "2026-12-14T01:00:00Z" };
    for (const [, patch] of vi.mocked(updateAIPostRun).mock.calls) Object.assign(run, patch);
    vi.mocked(listAIPostRuns).mockResolvedValue([run]);
    const page = await AIPostAdminPage({ searchParams: Promise.resolve({ muc: "nhat-ky" }) });
    const html = await new Response(await renderToReadableStream(page)).text();
    expect(html).toContain(`<td>${config.subjects[0]}</td>`);
    expect(html).toContain("<p>Bản đầu: Bản nháp chưa dẫn đoạn trích");
    expect(html).toContain("<p>Lần viết lại: Trích dẫn thứ 1 không khớp nguyên văn nguồn số 1.</p>");
  });

  it("reports a timeout during repair without a third request", async () => {
    fixture();
    vi.mocked(askAI).mockResolvedValueOnce(JSON.stringify({ ...modelReply, evidence: [] }))
      .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"));
    await expect(runAIPost(job.run_date, true)).resolves.toBe("error");
    expect(updateAIPostRun).toHaveBeenLastCalledWith(job, { state: "error", error: expect.stringContaining("Lần viết lại: Nhà cung cấp AI phản hồi quá chậm.") });
    expect(askAI).toHaveBeenCalledTimes(2);
  });

  it("does not spend a rewrite on an initial provider failure", async () => {
    fixture();
    vi.mocked(askAI).mockRejectedValueOnce(new Error("provider"));
    await expect(runAIPost(job.run_date, true)).resolves.toBe("error");
    expect(askAI).toHaveBeenCalledTimes(1);
    expect(finishAIPostRun).not.toHaveBeenCalled();
  });

  it.each([
    ['{"title":"Bài viết', "chưa kết thúc"],
    [JSON.stringify({ ...modelReply, imagePrompt: null }), "mô tả ảnh"],
    [JSON.stringify({ ...modelReply, evidence: Array(5).fill(modelReply.evidence[0]) }), "Quá nhiều trích dẫn"],
  ])("repairs malformed drafts once before generating one image: %s", async (raw, reason) => {
    fixture();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ result: { image: (await photo()).toString("base64") } })));
    vi.mocked(askAI).mockResolvedValueOnce(raw);
    await expect(runAIPost(job.run_date, true)).resolves.toBe("published");
    expect(askAI).toHaveBeenCalledTimes(2);
    const repair = vi.mocked(askAI).mock.calls[1][2];
    expect(JSON.parse(repair.messages[0].content).repair.reason).toContain(reason);
    expect(uploadGeneratedCommunityImage).toHaveBeenCalledTimes(1);
    expect(finishAIPostRun).toHaveBeenCalledTimes(1);
  });

  it("records both format errors without exposing the raw response or publishing", async () => {
    fixture();
    vi.mocked(askAI).mockResolvedValueOnce("private text").mockResolvedValueOnce("null");
    await expect(runAIPost(job.run_date, true)).resolves.toBe("error");
    expect(askAI).toHaveBeenCalledTimes(2);
    const message = vi.mocked(updateAIPostRun).mock.calls.at(-1)?.[1].error;
    expect(message).toMatch(/Bản đầu: .*JSON.*\nLần viết lại: .*tiêu đề/);
    expect(message).not.toContain("private text");
    expect(uploadGeneratedCommunityImage).not.toHaveBeenCalled();
    expect(finishAIPostRun).not.toHaveBeenCalled();
  });

  it("does not write after losing ownership while recording the subject", async () => {
    fixture();
    vi.mocked(updateAIPostRun).mockResolvedValueOnce(false);
    await expect(runAIPost(job.run_date, true)).resolves.toBe("stale");
    expect(askAI).not.toHaveBeenCalled();
  });

  it("does not create anything when another runner already claimed the schedule", async () => {
    fixture();
    vi.mocked(claimAIPostRun).mockResolvedValue(null);
    await expect(runAIPost(job.run_date, true)).resolves.toBe("skipped");
    expect(askAI).not.toHaveBeenCalled();
  });

  it("keeps the draft if the image fails and can retry without a second text call", async () => {
    fixture();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ errors: [{ code: 3036 }] }, { status: 429 }))
      .mockResolvedValueOnce(Response.json({ result: { image: (await photo()).toString("base64") } })));
    await expect(runAIPost(job.run_date, true)).resolves.toBe("error");
    const draft = vi.mocked(updateAIPostRun).mock.calls.find(([, patch]) => patch.draft)?.[1].draft;
    expect(draft).toBeDefined();
    expect(updateAIPostRun).toHaveBeenLastCalledWith(job, { state: "error", error: expect.stringContaining("hết Neurons") });
    vi.mocked(claimAIPostRun).mockResolvedValue({ ...job, draft: draft! });
    await expect(runAIPost(job.run_date, true)).resolves.toBe("published");
    expect(askAI).toHaveBeenCalledTimes(1);
  });

  it("does not request an image if an admin turns off the schedule after generation starts", async () => {
    fixture();
    vi.stubGlobal("fetch", vi.fn());
    vi.mocked(readAIPostSettings).mockResolvedValueOnce(config).mockResolvedValueOnce({ ...config, mode: "off", revision: 2 });
    await expect(runAIPost(job.run_date, true)).resolves.toBe("error");
    expect(updateAIPostRun).toHaveBeenCalledWith(job, expect.objectContaining({ draft: expect.any(Object) }));
    expect(fetch).not.toHaveBeenCalled();
    expect(finishAIPostRun).not.toHaveBeenCalled();
  });

  it("uses Vietnam date and rejects unauthenticated cron calls", async () => {
    vi.stubEnv("OG_AI_POSTS_CRON_SECRET", "x".repeat(32));
    const date = new Date("2026-12-13T17:03:00Z");
    expect(vietnamDate(date)).toBe("2026-12-14");
    expect(isDailyPostDue("00:00", date)).toBe(true);
    expect(isDailyPostDue("00:04", date)).toBe(false);
    const denied = await POST(new Request("http://example.test/api/cron/ai-community", { method: "POST" }));
    expect(denied.status).toBe(401);
    expect(claimAIPostRun).not.toHaveBeenCalled();
  });

  it("runs each schedule only in its own window and sends its own subject and category", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    fixture();
    const slot: AIPostSchedule = { id: "8ea37a83-c410-4bd8-94ed-838ddbbe298a", mode: "review", run_time: "17:13",
      topic: "hoi-dap", subjects: ["Bảo quản thức ăn"], recurrence: { kind: "weekly", weekdays: [1] } };
    vi.mocked(readAIPostSettings).mockResolvedValue({ ...config, extra_schedules: [slot] });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => photo().then(image =>
      Response.json({ result: { image: image.toString("base64") } }))));

    vi.setSystemTime(new Date("2026-12-14T01:00:00Z"));
    await expect(runAIPost(job.run_date, false, slot.id)).resolves.toBe("skipped");
    await expect(runAIPost(job.run_date)).resolves.toBe("published");
    vi.setSystemTime(new Date("2026-12-14T10:13:00Z"));
    const evening = { ...job, slot_id: slot.id, post_id: "evening-post" };
    vi.mocked(claimAIPostRun).mockResolvedValue(evening);
    vi.mocked(finishAIPostRun).mockResolvedValue("review");
    await expect(runAIPost(job.run_date, false, slot.id)).resolves.toBe("review");
    expect(claimAIPostRun).toHaveBeenCalledTimes(2);
    expect(claimAIPostRun).toHaveBeenLastCalledWith(job.run_date, false, expect.objectContaining({ id: slot.id, mode: "review" }), 1);
    expect(askAI).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), expect.objectContaining({
      messages: [expect.objectContaining({ content: expect.stringContaining("Bảo quản thức ăn") })],
    }));
    expect(finishAIPostRun).toHaveBeenLastCalledWith(evening, 1, expect.objectContaining({ topic: "hoi-dap" }));
    vi.setSystemTime(new Date("2026-12-15T10:13:00Z"));
    await expect(runAIPost(undefined, false, slot.id)).resolves.toBe("skipped");
    expect(claimAIPostRun).toHaveBeenCalledTimes(2);
  });
});

it("allows a shared clock time on different days and validates exact dates", () => {
  const monday: AIPostSchedule = { id: "main", ...config, recurrence: { kind: "weekly", weekdays: [1] } };
  expect(parseAIPostRecurrence({ kind: "weekly", weekdays: [] })).toBeNull();
  expect(parseAIPostRecurrence({ kind: "weekly", weekdays: [2, 1, 2] })).toEqual({ kind: "weekly", weekdays: [1, 2] });
  expect(parseAIPostRecurrence({ kind: "once", date: "2026-02-30" })).toBeNull();
  expect(scheduleMatchesDate(monday.recurrence, vietnamDate(new Date("2026-12-13T17:03:00Z")))).toBe(true);
  expect(overlappingAIPostSchedules(monday, { ...monday, recurrence: { kind: "once", date: "2026-12-14" } })).toBe(true);
  expect(overlappingAIPostSchedules(monday, { ...monday, recurrence: { kind: "once", date: "2026-12-15" } })).toBe(false);
  expect(overlappingAIPostSchedules(monday, { ...monday, recurrence: { kind: "weekly", weekdays: [2] } })).toBe(false);
  expect(overlappingAIPostSchedules(monday, { ...monday, recurrence: { kind: "daily" } })).toBe(true);
});

it("rotates subjects and rejects unattributed claims and quotes that are not in the source", () => {
  expect(nextPostSubject(["A", "B", "C"], ["B", "A"])).toBe("C");
  expect(nextPostSubject(["A", "B"], ["B", "A"])).toBe("A");
  expect(parseWritingDraft(JSON.stringify(modelReply), [source]).sources).toEqual([source.title]);
  expect(() => parseWritingDraft(JSON.stringify({ ...modelReply, body: modelReply.body + " Tăng trọng 30%." }), [source])).toThrow("tăng trọng");
  expect(() => parseWritingDraft(JSON.stringify({ ...modelReply, evidence: [{ id: "1", quote: "Nguồn tự tạo về thức ăn." }] }), [source])).toThrow("không khớp nguyên văn");
});
