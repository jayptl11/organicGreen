import { expect, it } from "vitest";
import { pageHelp } from "@/lib/chat-prompt";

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
