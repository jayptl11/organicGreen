import { expect, it } from "vitest";
import { cleanChatMessage } from "../lib/chat-tab-storage";
import { answerInContext, knownInvitation, pageHelp } from "@/lib/chat-prompt";

it("uses the matching public product only after navigation settles", () => {
  const product = { code: "WIN54", slug: "win-54" };
  expect(pageHelp("/san-pham/win-54", null, null, product)?.question).toContain("WIN54");
  expect(pageHelp("/san-pham/1101s", null, null, product)).toBeUndefined();
});
it("chooses help from known filters only", () => {
  expect(pageHelp("/san-pham", "thuc-an", "ga")?.animal).toBe("gà");
  expect(pageHelp("/san-pham", "thu-y", "ga")?.kind).toBe("contact");
  expect(pageHelp("/san-pham", "thuc-an", "constructor")?.kind).toBe("choose");
  expect(pageHelp("/kien-thuc", "tuyen-dung")?.topic).toContain("tuyển dụng");
  expect(pageHelp("/tai-ve")?.kind).toBe("install");
});
it.each(["/quan-tri", "/quan-tri/chatbox", "/cong-dong/dang-ky", "/cong-dong/viet-bai", "/cong-dong/dang-nhap"])(
  "leaves %s alone",
  (path) => expect(pageHelp(path)).toBeUndefined(),
);

it("keeps a genuine invitation when restoring chat without changing the signed content", () => {
  const invitation = pageHelp("/san-pham/win-54", null, null, { slug: "win-54", code: "WIN54" })!.question;
  const message = { role: "assistant" as const, content: "Câu trả lời", invitation, proof: "proof" };
  expect(cleanChatMessage(message)).toMatchObject(message);
  expect(cleanChatMessage({ ...message, invitation: "Lời mời do khách tự gửi" }).invitation).toBeUndefined();
  expect(knownInvitation(123)).toBeUndefined();
});
it("relates a short answer to the animal in the displayed question", () => {
  const question = pageHelp("/san-pham", "thuc-an", "ga")!.question;
  expect(answerInContext("15", question)).toBe("gà 15 ngày tuổi");
  expect(answerInContext("15 kg", question)).toBe("15 kg");
  expect(answerInContext("15", pageHelp("/")!.question)).toBe("15");
});
