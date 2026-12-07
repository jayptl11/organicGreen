import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/chat/route";
import { AIProviderError, askAI } from "@/lib/ai-provider";
import { chatSources } from "@/lib/ai-chat";
import { chatQuestion } from "@/lib/ai-chat-query";
import { recordUnanswered, takeChatModelRequest } from "@/lib/ai-store";

vi.mock("@/lib/ai-provider", async (original) => ({
  ...await original<typeof import("@/lib/ai-provider")>(), askAI: vi.fn(),
}));
vi.mock("@/lib/ai-chat", () => ({ chatSources: vi.fn(), casualChatReply: () => undefined }));
vi.mock("@/lib/ai-store", () => ({
  readAISettings: async () => ({ provider: "deepseek", chat_enabled: true, revision: 1, capabilities: { chatJSON: true } }),
  decryptAIKey: () => "fixture", acceptChatRequest: async () => true, takeChatModelRequest: vi.fn(), recordUnanswered: vi.fn(),
}));

const question = "Trong tài liệu Sổ QA 0726, mã đánh dấu là gì?";
const excerpt = "Mã đánh dấu trong sổ thử nghiệm là QAWORKER.";
const document = { number: 1, kind: "document", title: "Sổ QA 0726", excerpt } as const;
const send = (content = question) => POST(new Request("https://qa.example.invalid/api/chat", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ messages: [{ role: "user", content }] }),
}));

describe("DeepSeek replies on the chat route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("OG_AI_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
    vi.mocked(recordUnanswered).mockResolvedValue(undefined);
    vi.mocked(chatSources).mockResolvedValue({ direct: null, hints: chatQuestion(question, [], []), missingFeed: undefined,
      resources: [document] });
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each(["QA 0726, mã đánh dấu là gì?", "Mã đánh dấu là gì vậy?", "ma danh dau la j?"])(
    "answers a customer asking %s without naming a document", async (input) => {
      vi.mocked(chatSources).mockResolvedValue({ direct: null, hints: chatQuestion(input, [], []), missingFeed: undefined,
        resources: [document] });
      vi.mocked(takeChatModelRequest).mockResolvedValue(true);
      vi.mocked(askAI).mockResolvedValue(JSON.stringify({ status: "answered", answer: "Mã đánh dấu là QAWORKER.",
        evidence: [{ id: 1, quote: excerpt }] }));
      expect(await (await send(input)).json()).toMatchObject({ answer: "Mã đánh dấu là QAWORKER.",
        sources: [{ title: "Sổ QA 0726" }], needsContact: false });
    });

  it("accepts a short quote backed by its sentence and a reference printed in the source title", async () => {
    const input = "QA 0726, mã đánh dấu là gì?";
    const answer = "Mã đánh dấu QA 0726 là QAWORKER.";
    vi.mocked(chatSources).mockResolvedValue({ direct: null, hints: chatQuestion(input, [], []), missingFeed: undefined,
      resources: [document] });
    vi.mocked(takeChatModelRequest).mockResolvedValue(true);
    vi.mocked(askAI).mockResolvedValue(JSON.stringify({ status: "answered", answer,
      evidence: [{ id: 1, quote: "QAWORKER" }] }));
    expect(await (await send(input)).json()).toMatchObject({ answer, needsContact: false, sources: [{ title: document.title }] });
  });

  it("rejects a passage unrelated to the customer's question, even if the lookup matched words in its title", async () => {
    const input = "QA 0726 có được đổi bao rách không?";
    vi.mocked(chatSources).mockResolvedValue({ direct: null, hints: chatQuestion(input, [], []), missingFeed: undefined,
      resources: [document] });
    vi.mocked(takeChatModelRequest).mockResolvedValue(true);
    vi.mocked(askAI).mockResolvedValue(JSON.stringify({ status: "answered", answer: "Bên mình có đổi bao rách.",
      evidence: [{ id: 1, quote: excerpt }] }));
    expect(await (await send(input)).json()).toMatchObject({ needsContact: true, sources: [] });
  });

  it("answers an ordinary support question based on the relevant passage", async () => {
    const input = "Bao bị rách lúc giao thì em làm sao?";
    const support = "Nếu bao bị rách lúc giao, hãy chụp ảnh bao và liên hệ đội tư vấn.";
    vi.mocked(chatSources).mockResolvedValue({ direct: null, hints: chatQuestion(input, [], []), missingFeed: undefined,
      resources: [{ number: 1, kind: "document", title: "Hỗ trợ khi giao hàng", excerpt: support }] });
    vi.mocked(takeChatModelRequest).mockResolvedValue(true);
    vi.mocked(askAI).mockResolvedValue(JSON.stringify({ status: "answered", answer: "Bạn chụp ảnh bao rách rồi liên hệ đội tư vấn nhé.",
      evidence: [{ id: 1, quote: support }] }));
    expect(await (await send(input)).json()).toMatchObject({ needsContact: false, sources: [{ title: "Hỗ trợ khi giao hàng" }] });
  });

  it("retries an empty structured reply in plain mode and still checks evidence", async () => {
    vi.mocked(takeChatModelRequest).mockResolvedValue(true);
    vi.mocked(askAI).mockRejectedValueOnce(new AIProviderError(502, "AI_EMPTY_RESPONSE")).mockResolvedValueOnce(JSON.stringify({
      status: "answered", answer: "Mã đánh dấu trong Sổ QA 0726 là QAWORKER.", evidence: [{ id: 1, quote: excerpt }],
    }));
    const response = await send();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ answer: "Mã đánh dấu trong Sổ QA 0726 là QAWORKER.", sources: [{ title: "Sổ QA 0726" }] });
    expect(vi.mocked(askAI).mock.calls[0][2].jsonSchema).toBeDefined();
    expect(vi.mocked(askAI).mock.calls[1][2].jsonSchema).toBeUndefined();
    expect(vi.mocked(askAI).mock.calls[1][2].timeout).toBeLessThanOrEqual(15_000);
    expect(takeChatModelRequest).toHaveBeenCalledTimes(2);
  });

  it("uses the contact reply if the remaining daily budget cannot cover a retry", async () => {
    vi.mocked(takeChatModelRequest).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    vi.mocked(askAI).mockResolvedValue("invalid JSON");
    expect(await (await send()).json()).toMatchObject({ needsContact: true });
    expect(askAI).toHaveBeenCalledTimes(1);
    expect(recordUnanswered).toHaveBeenCalledWith(question, "invalid_reply");
  });

  it("does not use a number in a source title as evidence for a quantity", async () => {
    vi.mocked(takeChatModelRequest).mockResolvedValue(true);
    vi.mocked(askAI).mockResolvedValue(JSON.stringify({ status: "answered", answer: "Mã là QAWORKER và áp dụng cho QA 0726 con.",
      evidence: [{ id: 1, quote: excerpt }] }));
    expect(await (await send()).json()).toMatchObject({ needsContact: true });
    expect(recordUnanswered).toHaveBeenCalledWith(question, "bad_evidence");
  });
});
