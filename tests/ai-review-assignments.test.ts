import { afterEach, expect, it, vi } from "vitest";
import { defaultAISettings, moderationModeFor } from "@/lib/ai-config";
import { postReviewVerdict } from "@/lib/ai-moderation";
import { aiKeyDisplay, aiSettingsView, encryptAIKey } from "@/lib/ai-store";

afterEach(() => vi.unstubAllEnvs());

it("keeps comment and post modes independent from the Chatbox connection", () => {
  const config = { ...defaultAISettings, provider: "deepseek" as const,
    capabilities: { images: false, video: false, commentModeration: true },
    comment_review: { mode: "off" as const, model: "deepseek-flash", images: false },
    post_review: { mode: "suggest" as const, model: "vision-model", images: true } };
  expect(moderationModeFor(config, "comment")).toBe("off");
  expect(moderationModeFor(config, "post")).toBe("suggest");
  expect(moderationModeFor({ ...config, comment_review: null }, "comment")).toBe("auto");
});

it("exposes only the saved key suffix in the settings view", () => {
  vi.stubEnv("OG_AI_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
  const plain = "fixture-secret-9fk2";
  const encrypted_key = encryptAIKey(plain);
  const view = aiSettingsView({ ...defaultAISettings, encrypted_key });
  expect(view).toMatchObject({ hasKey: true, keySuffix: "9fk2" });
  expect(JSON.stringify(view)).not.toContain(plain);
  expect(JSON.stringify(view)).not.toContain(encrypted_key);
  expect(aiKeyDisplay(encryptAIKey("1234"))).toEqual({});
  expect(aiKeyDisplay("bad ciphertext")).toEqual({ keyUnreadable: true });
});

it.each([
  ["clean", ["clean", "clean"], "clean"],
  ["clean", ["clean"], "review"],
  ["clean", ["clean", "review"], "review"],
  ["review", ["clean", "clean"], "review"],
  ["clean", ["clean", "spam"], "spam"],
])("uses the result for the text and every attachment (%s, %j)", (text, attachments, verdict) => {
  expect(postReviewVerdict(JSON.stringify({ text, attachments, reason: "Kiểm thử" }), 2).verdict).toBe(verdict);
});
