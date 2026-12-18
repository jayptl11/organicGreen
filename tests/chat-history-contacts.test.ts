import { beforeEach, expect, it, vi } from "vitest";
import { readChatForReply, readChatTurns, saveChatTurn } from "@/lib/chat-history-data";

const mock = vi.hoisted(() => ({ admin: vi.fn(), from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: mock.admin }));
vi.mock("@/lib/config", async original => ({ ...await original<typeof import("@/lib/config")>(), localDemo: () => false }));
vi.mock("@/lib/supabase", () => ({ authenticatedDatabase: async () => ({ from: mock.from }), serviceDatabase: () => ({ rpc: mock.rpc }) }));
vi.mock("@/lib/site-content-data", () => ({ readSiteContact: async () => { throw new Error("No test contacts"); } }));

const owner = "00000000-0000-4000-8000-000000000033";
const session = "00000000-0000-4000-8000-000000000034";
const contact = "Nhắn qa@example.test, gọi 0901 234 567 hoặc mở https://example.test/tu-van";

beforeEach(() => vi.resetAllMocks());

it("saves full contact text for the admin transcript while removing credentials", async () => {
  mock.rpc.mockResolvedValue({ data: session, error: null });
  const secret = "sk-fake-secret-test-key";
  await expect(saveChatTurn(owner, undefined, { question: `${contact} ${secret}`,
    reply: { role: "assistant", content: `${contact} https://example.test/reset#token_hash=fixture-secret` } })).resolves.toBe(session);
  expect(mock.rpc).toHaveBeenCalledWith("og_append_chat_history", expect.objectContaining({
    p_title: expect.stringContaining("[email]"), p_question: `${contact} [thông tin riêng]`,
    p_reply: expect.objectContaining({ content: `${contact} https://example.test/reset#token_hash=[thông tin riêng]` }),
  }));
});

function mockStoredTurn() {
  const sessionQuery = { eq: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: { id: session, user_id: owner }, error: null }) };
  const turnsQuery = { eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), limit: vi.fn().mockResolvedValue({
    data: [{ id: 1, question: contact, reply: { role: "assistant", content: contact } }], error: null,
  }) };
  mock.from.mockImplementation((table: string) => ({ select: () => table === "og_chat_sessions" ? sessionQuery : turnsQuery }));
  return sessionQuery;
}

it("shows the original contact fields in the authenticated admin transcript", async () => {
  mockStoredTurn();
  mock.admin.mockResolvedValue({});
  const result = await readChatTurns(null, session, 20);
  expect(mock.admin).toHaveBeenCalled();
  expect(result?.turns[0]).toMatchObject({ question: contact, reply: { content: contact } });
});

it("keeps contact details masked in the Chatbox history and model context", async () => {
  const query = mockStoredTurn();
  for (const result of [await readChatTurns(owner, session, 20), await readChatForReply(owner, session)]) {
    const turn = result?.turns[0];
    expect(turn?.question).toBe("Nhắn [email], gọi [số điện thoại] hoặc mở [đường dẫn]");
    expect(turn?.reply.content).toBe(turn?.question);
  }
  expect(query.eq).toHaveBeenCalledWith("user_id", owner);
  expect(mock.admin).not.toHaveBeenCalled();
});
