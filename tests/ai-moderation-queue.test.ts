import { beforeEach, expect, it, vi } from "vitest";
import { scheduleAIReview } from "@/lib/ai-moderation";

const test = vi.hoisted(() => ({
  after: vi.fn(), rpc: vi.fn(), post: vi.fn(), reviews: vi.fn(), settings: vi.fn(), model: vi.fn(), download: vi.fn(),
}));

vi.mock("next/server", () => ({ after: test.after }));
vi.mock("next/cache", async original => ({
  ...await original<typeof import("next/cache")>(), revalidatePath: vi.fn(), revalidateTag: vi.fn(),
}));
vi.mock("@/lib/config", async original => ({ ...await original<typeof import("@/lib/config")>(), localDemo: () => false }));
vi.mock("@/lib/ai-store", () => ({ readAISettings: test.settings, decryptAIKey: () => "test-key" }));
vi.mock("@/lib/ai-connection-store", () => ({
  readAIConnection: async () => ({ provider: "compatible", base_url: "https://openrouter.ai/api/v1", encrypted_key: "test" }),
}));
vi.mock("@/lib/ai-provider", () => ({ askAI: test.model }));
vi.mock("@/lib/supabase", () => ({
  serviceDatabase: () => ({
    rpc: test.rpc,
    from: (table: string) => ({
      select: () => ({ eq: () => table === "community_posts" ? { maybeSingle: test.post } :
        { in: () => ({ order: test.reviews }) } }),
    }),
    storage: { from: () => ({ download: test.download }) },
  }),
}));

const target = { kind: "post" as const, id: "c7e1d3b5-7455-4111-8886-8bb290b39b1c", revision: 2 };
const video = "609f115e-bb61-4aa5-8b59-f93a3900e2a4.mp4";

function settings(video: boolean) {
  return { revision: 7, post_review_connection_id: "connection", post_review: { mode: "auto", model: "video-model", images: true, video } };
}

beforeEach(() => {
  vi.resetAllMocks();
  test.settings.mockResolvedValue(settings(true));
  test.post.mockResolvedValue({ data: { id: target.id, revision: target.revision, review_state: "pending",
    author_id: "8d38e1e1-a419-4933-9236-44e89313d74e", pending: { title: "A", body: "B", images: [], video_file: video } } });
  test.rpc.mockResolvedValue({ data: true });
  test.download.mockResolvedValue({ data: new Blob(["test-video"]) });
  test.model.mockResolvedValue(JSON.stringify({ text: "clean", attachments: ["clean"], reason: "Nội dung phù hợp." }));
});

it("claims a saved review before responding and later sends MP4 to the assigned model", async () => {
  await expect(scheduleAIReview(target)).resolves.toBe("started");
  expect(test.rpc).toHaveBeenCalledWith("og_ai_claim_review", expect.objectContaining({ p_revision: 2, p_config: 7 }));
  expect(test.rpc.mock.invocationCallOrder[0]).toBeLessThan(test.after.mock.invocationCallOrder[0]);
  expect(test.model).not.toHaveBeenCalled();
  await test.after.mock.calls[0][0]();
  expect(test.model).toHaveBeenCalledWith(expect.objectContaining({ model: "video-model" }), "test-key",
    expect.objectContaining({ media: [{ mime: "video/mp4", data: Buffer.from("test-video") }] }));
  expect(test.rpc).toHaveBeenLastCalledWith("og_ai_finish_review", expect.objectContaining({ p_verdict: "clean", p_error: false }));
});

it("keeps a video for manual review when the video setting is off", async () => {
  test.settings.mockResolvedValue(settings(false));
  await expect(scheduleAIReview(target)).resolves.toBe("started");
  await test.after.mock.calls[0][0]();
  expect(test.download).not.toHaveBeenCalled();
  expect(test.model).not.toHaveBeenCalled();
  expect(test.rpc).toHaveBeenLastCalledWith("og_ai_finish_review", expect.objectContaining({ p_verdict: "review" }));
});

it("returns the running review without scheduling another request", async () => {
  test.rpc.mockResolvedValue({ data: false });
  test.reviews.mockResolvedValue({ data: [{ subject_id: target.id, revision: target.revision, state: "running", started_at: new Date().toISOString() }] });
  await expect(scheduleAIReview(target, true)).resolves.toBe("running");
  expect(test.after).not.toHaveBeenCalled();
  expect(test.model).not.toHaveBeenCalled();
});

it("distinguishes an outdated post revision from a successful request", async () => {
  await expect(scheduleAIReview({ ...target, revision: 1 }, true)).resolves.toBe("stale");
  expect(test.rpc).not.toHaveBeenCalled();
});
