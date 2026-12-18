import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/chat/route";
import { AIProviderError, askAI } from "@/lib/ai-provider";
import { chatSources } from "@/lib/ai-chat";
import { chatQuestion } from "@/lib/ai-chat-query";
import { chatReplyValid } from "@/lib/ai-chat-session";
import { chatHistoryOwner, readChatForReply, saveChatTurn } from "@/lib/chat-history-data";
import { recordUnanswered, takeChatModelRequest } from "@/lib/ai-store";
import { demoProducts } from "@/lib/seed";

vi.mock("@/lib/ai-provider", async (original) => ({
  ...await original<typeof import("@/lib/ai-provider")>(), askAI: vi.fn(),
}));
vi.mock("@/lib/ai-chat", () => ({ chatSources: vi.fn(), casualChatReply: () => undefined }));
vi.mock("@/lib/ai-store", () => ({
  readAISettings: async () => ({ provider: "deepseek", chat_enabled: true, revision: 1, capabilities: { chatJSON: true } }),
  decryptAIKey: () => "fixture", acceptChatRequest: async () => true, takeChatModelRequest: vi.fn(), recordUnanswered: vi.fn(),
}));
vi.mock("@/lib/chat-history-data", () => ({ chatHistoryOwner: vi.fn(), readChatForReply: vi.fn(), saveChatTurn: vi.fn() }));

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
    vi.mocked(chatHistoryOwner).mockResolvedValue(null);
    vi.mocked(chatSources).mockResolvedValue({ direct: null, hints: chatQuestion(question, [], []), missingFeed: undefined, recommendations: [],
      resources: [document] });
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each(["QA 0726, mã đánh dấu là gì?", "Mã đánh dấu là gì vậy?", "ma danh dau la j?"])(
    "answers a customer asking %s without naming a document", async (input) => {
      vi.mocked(chatSources).mockResolvedValue({ direct: null, hints: chatQuestion(input, [], []), missingFeed: undefined, recommendations: [],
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
    vi.mocked(chatSources).mockResolvedValue({ direct: null, hints: chatQuestion(input, [], []), missingFeed: undefined, recommendations: [],
      resources: [document] });
    vi.mocked(takeChatModelRequest).mockResolvedValue(true);
    vi.mocked(askAI).mockResolvedValue(JSON.stringify({ status: "answered", answer,
      evidence: [{ id: 1, quote: "QAWORKER" }] }));
    expect(await (await send(input)).json()).toMatchObject({ answer,
      needsContact: false, sources: [{ title: document.title }] });
  });

  it("rejects a passage unrelated to the customer's question, even if the lookup matched words in its title", async () => {
    const input = "QA 0726 có được đổi bao rách không?";
    vi.mocked(chatSources).mockResolvedValue({ direct: null, hints: chatQuestion(input, [], []), missingFeed: undefined, recommendations: [],
      resources: [document] });
    vi.mocked(takeChatModelRequest).mockResolvedValue(true);
    vi.mocked(askAI).mockResolvedValue(JSON.stringify({ status: "answered", answer: "Bên mình có đổi bao rách.",
      evidence: [{ id: 1, quote: excerpt }] }));
    expect(await (await send(input)).json()).toMatchObject({ needsContact: true, sources: [] });
  });

  it("answers an ordinary support question based on the relevant passage", async () => {
    const input = "Bao bị rách lúc giao thì em làm sao?";
    const support = "Nếu bao bị rách lúc giao, hãy chụp ảnh bao và liên hệ đội tư vấn.";
    const recommendations = [{ title: "Nhật ký nhận bao cám bị rách", href: "/cong-dong/bai-viet/nhan-bao", section: "community" as const }];
    vi.mocked(chatSources).mockResolvedValue({ direct: null, hints: chatQuestion(input, [], []), missingFeed: undefined, recommendations,
      resources: [{ number: 1, kind: "document", title: "Hỗ trợ khi giao hàng", excerpt: support }] });
    vi.mocked(takeChatModelRequest).mockResolvedValue(true);
    vi.mocked(askAI).mockResolvedValue(JSON.stringify({ status: "answered", answer: "Bạn chụp ảnh bao rách rồi liên hệ đội tư vấn nhé.",
      evidence: [{ id: 1, quote: support }] }));
    expect(await (await send(input)).json()).toMatchObject({ needsContact: false, sources: [{ title: "Hỗ trợ khi giao hàng" }], recommendations });
    expect(vi.mocked(askAI).mock.calls[0][2].system).not.toContain(recommendations[0].title);
    expect(vi.mocked(askAI).mock.calls[0][2].system).not.toContain(recommendations[0].href);
  });

  it("retries an empty structured reply in plain mode and still checks evidence", async () => {
    vi.mocked(takeChatModelRequest).mockResolvedValue(true);
    vi.mocked(askAI).mockRejectedValueOnce(new AIProviderError(502, "AI_EMPTY_RESPONSE")).mockResolvedValueOnce(JSON.stringify({
      status: "answered", answer: "Mã đánh dấu trong Sổ QA 0726 là QAWORKER.", evidence: [{ id: 1, quote: excerpt }],
    }));
    const response = await send();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ answer: "Mã đánh dấu trong Sổ QA 0726 là QAWORKER.",
      sources: [{ title: "Sổ QA 0726" }] });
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

  it("signs the complete installation reply without an unnecessary follow-up", async () => {
    const input = "Cài Organic Green trên Android như thế nào?";
    const direct = { answer: "Mở Organic Green bằng Chrome.", needsContact: false,
      sources: [{ title: "Hướng dẫn Android", href: "/tai-ve#android-heading" }] };
    vi.mocked(chatSources).mockResolvedValue({ direct, hints: chatQuestion(input, [], []), missingFeed: undefined, resources: [], recommendations: [] });
    const response = await send(input);
    const { answer, proof } = await response.json();
    expect(answer).toBe(direct.answer);
    const session = response.headers.get("set-cookie")?.match(/og_ai_session=([^;]+)/)?.[1];
    expect(session && chatReplyValid(session, input, answer, proof)).toBe(true);
    expect(askAI).not.toHaveBeenCalled();
    expect(saveChatTurn).not.toHaveBeenCalled();
  });

  it("saves a signed-in question and the server's answer in an owned thread", async () => {
    const owner = "70e64cf0-0d08-4b50-9499-b50ec57edc53";
    const threadId = "8dd26e29-94e8-492d-aed8-8f81834300d8";
    const direct = { answer: "Bạn mở trang sản phẩm.", needsContact: false, sources: [] };
    vi.mocked(chatHistoryOwner).mockResolvedValue(owner);
    vi.mocked(saveChatTurn).mockResolvedValue(threadId);
    vi.mocked(chatSources).mockResolvedValue({ direct, hints: chatQuestion(question, [], []), missingFeed: undefined, resources: [], recommendations: [] });
    expect(await (await send()).json()).toMatchObject({ threadId, answer: direct.answer });
    expect(saveChatTurn).toHaveBeenCalledWith(owner, undefined, expect.objectContaining({ question,
      reply: { role: "assistant", content: direct.answer, sources: [], needsContact: false, recommendations: [] } }));
  });

  it("rejects another account's history id before answering or writing", async () => {
    const threadId = "8dd26e29-94e8-492d-aed8-8f81834300d8";
    vi.mocked(chatHistoryOwner).mockResolvedValue("70e64cf0-0d08-4b50-9499-b50ec57edc53");
    vi.mocked(readChatForReply).mockResolvedValue(null);
    const request = new Request("https://qa.example.invalid/api/chat", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ threadId, messages: [{ role: "user", content: question }] }) });
    expect((await POST(request)).status).toBe(404);
    expect(chatSources).not.toHaveBeenCalled();
    expect(saveChatTurn).not.toHaveBeenCalled();
  });

  it("uses the model's clarification as the only question in the reply", async () => {
    const input = "Gà nên dùng giai đoạn nào?";
    vi.mocked(chatSources).mockResolvedValue({ direct: null, hints: chatQuestion(input, [], demoProducts), missingFeed: undefined,
      recommendations: [], resources: [] });
    vi.mocked(takeChatModelRequest).mockResolvedValue(true);
    vi.mocked(askAI).mockResolvedValue('{"status":"clarify","field":"stage"}');
    expect(await (await send(input)).json()).toMatchObject({ answer: "Đàn gà của bạn bao nhiêu ngày tuổi?" });
  });

  it("suggests a contact channel when the current price is missing", async () => {
    const input = "Giá 1101S hôm nay bao nhiêu?";
    vi.mocked(chatSources).mockResolvedValue({ direct: null, hints: chatQuestion(input, [], demoProducts), missingFeed: undefined, resources: [], recommendations: [] });
    expect(await (await send(input)).json()).toMatchObject({ answer: expect.stringMatching(/chưa tìm thấy giá bán đang áp dụng cho 1101S/),
      needsContact: true });
    expect(askAI).not.toHaveBeenCalled();
  });
});
