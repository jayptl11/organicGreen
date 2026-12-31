import { expect, it } from "vitest";
import { chatActions } from "../lib/chat-actions";

const reply = (content: string) => ({ role: "assistant" as const, content });
it("offers a callback for a FAQ or invitation even without a handoff flag", () => {
  const faq = reply("Bạn có thể bấm Để lại thông tin để đội tư vấn gọi lại.");
  expect(chatActions(faq).consult).toBe(true);
  expect(chatActions(faq, true).consult).toBe(false);
  expect(chatActions({ ...reply("Bạn cần hỗ trợ?"), needsContact: true }).consult).toBe(true);
});
it("uses company contact actions and product controls for the right replies", () => {
  expect(chatActions(reply("Hotline tư vấn Organic Green")).contact).toBe(true);
  expect(chatActions(reply("Cảm ơn bạn!"))).toMatchObject({ consult: false, contact: false, options: [] });
  expect(
    chatActions({
      ...reply("Thức ăn cho lợn"),
      sources: [{ href: "/san-pham/1101s", title: "1101S", product: { code: "1101S", stage: "Tập ăn" } }],
    }).products,
  ).toBe(true);
});
it("offers a one-tap next question only for matching prompts", () => {
  expect(chatActions(reply("Anh/chị đang nuôi con gì?")).options).toEqual(["Lợn", "Gà", "Vịt"]);
  expect(chatActions(reply("Lợn còn tập ăn hay đã cai sữa?")).options).toEqual(["Chưa cai sữa", "Đã cai sữa"]);
});
