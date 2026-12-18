import { describe, expect, it, vi } from "vitest";
import { groundedReply, type ChatResource } from "@/lib/ai-chat-evidence";
import { aiSearchTokens, chatIntent, chatQuestion } from "@/lib/ai-chat-query";
import { safeAdminNext } from "@/lib/auth";
import { cleanChatMessage } from "@/lib/chat-tab-storage";
import type { PublicChatContacts } from "@/lib/chat-privacy";
import { extractClientIp, normalizeClientIp } from "@/lib/client-ip";
import { authSiteOrigin } from "@/lib/config";

describe("P0 pre-handover fixes", () => {
  it("preserves Organic Green public contacts and safe contact links in assistant messages while masking user PII", () => {
    const contacts: PublicChatContacts = { numbers: ["0913194666", "0107875879"], emails: ["organicgreenvn@gmail.com"],
      links: ["https://zalo.me/1424710300967924670", "https://m.me/organicgreenHN"] };
    const assistant = cleanChatMessage({
      role: "assistant",
      content: "Hotline Organic Green: 0913 194 666 · Email: organicgreenvn@gmail.com · MST: 0107875879. Liên hệ riêng 0912345678, nongdan@example.test hoặc https://zalo.me/private.",
      sources: [
        { title: "Gọi 0913 194 666", href: "tel:0913194666" },
        { title: "Gửi email", href: "mailto:organicgreenvn@gmail.com" },
        { title: "Nhắn Zalo", href: "https://zalo.me/1424710300967924670" },
        { title: "Nhắn Messenger", href: "https://m.me/organicgreenHN" },
        { title: "Liên hệ", href: "/lien-he#nhan-tu-van" },
        { title: "Số riêng 0912345678", href: "tel:0912345678" },
        { title: "Zalo riêng", href: "https://zalo.me/private" },
        { title: "Liên kết riêng", href: "/lien-he?q=nongdan%40example.test" },
      ],
    }, contacts);
    expect(assistant.content).toContain("0913 194 666");
    expect(assistant.content).toContain("organicgreenvn@gmail.com");
    expect(assistant.content).toContain("0107875879");
    expect(assistant.content).not.toMatch(/0912345678|nongdan@example.test|zalo\.me\/private/);
    expect(assistant.sources?.at(-3)?.title).toContain("[số điện thoại]");
    expect(assistant.sources?.map((s) => s.href)).toEqual([
      "tel:0913194666",
      "mailto:organicgreenvn@gmail.com",
      "https://zalo.me/1424710300967924670",
      "https://m.me/organicgreenHN",
      "/lien-he#nhan-tu-van",
      undefined,
      undefined,
      undefined,
    ]);

    const user = cleanChatMessage({
      role: "user",
      content: "Gọi giúp em 0912345678 hoặc mail nongdan@example.test",
    });
    expect(user.content).toBe("Gọi giúp em [số điện thoại] hoặc mail [email]");
  });

  it("retains Vietnamese farming homograph keywords in aiSearchTokens", () => {
    expect(aiSearchTokens("Cách bảo quản cám?")).toEqual(expect.arrayContaining(["bao", "quan", "cam"]));
    expect(aiSearchTokens("cach bao quan cam")).toEqual(expect.arrayContaining(["bao", "quan", "cam"]));
    expect(aiSearchTokens("Heo con tập ăn cân nặng 10kg")).toEqual(expect.arrayContaining(["heo", "con", "tap", "an", "can", "nang"]));
    expect(aiSearchTokens("1101S giá bao nhiêu?")).not.toContain("bao");
    expect(aiSearchTokens("Bạn giúp mình xem giá bán")).toContain("ban");
  });

  it("avoids false price and contact intent collisions", () => {
    expect(chatIntent("1101S có phụ gia gì không?")).toBe("product");
    expect(chatIntent("Đánh giá của chuyên gia về cám heo")).toBe("product");
    expect(chatIntent("Giá thị trường heo hơi hôm nay")).toBe("knowledge");
    expect(chatIntent("Bảo quản cám ở đâu cho tốt?")).toBe("product");
    expect(chatIntent("Xem hạn sử dụng ở đâu trên bao?")).toBe("product");
    expect(chatIntent("Organic Green ở đâu?")).toBe("contact");
    expect(chatIntent("1101S giá bao nhiêu?")).toBe("price");
    expect(chatIntent("Xin báo giá cám heo")).toBe("price");
  });

  it("accepts decimal comma/dot equivalence and numbered lists in groundedReply", () => {
    const resource: ChatResource = {
      number: 1,
      kind: "product",
      title: "1101S — Hỗn hợp cho lợn tập ăn",
      href: "/san-pham/1101s",
      code: "1101S",
      animal: "heo",
      excerpt: "Protein thô tối thiểu 18.5%. Bảo quản nơi khô mát, thoáng gió.",
    };
    const q = chatQuestion("1101S có bao nhiêu đạm và bảo quản sao?", [], [{
      id: "p1", slug: "1101s", code: "1101S", name: "Hỗn hợp cho lợn tập ăn", category: "thuc-an",
      animal: "heo", stage: "Tập ăn", group_name: "", summary: "", details: resource.excerpt,
      image_url: null, images: [], status: "published", deleted_at: null, updated_at: "",
    }]);
    const reply = groundedReply({
      status: "answered",
      answer: "1. Đạm (protein thô) tối thiểu 18,5%.\n2. Bảo quản nơi khô mát, thoáng gió.",
      evidence: [{ id: 1, quote: "Protein thô tối thiểu 18.5%. Bảo quản nơi khô mát, thoáng gió." }],
    }, q, [resource], "2026-12-17");
    expect(reply).not.toBeNull();
    expect(reply?.answer).toContain("18,5%");
  });

  it("normalizes chained proxy IPs and IPv6 /64 prefixes safely", () => {
    expect(normalizeClientIp("203.0.113.5, 198.51.100.1")).toBe("203.0.113.5");
    expect(normalizeClientIp("::ffff:203.0.113.5")).toBe("203.0.113.5");
    expect(normalizeClientIp("2001:db8:abcd:12::1")).toBe("2001:0db8:abcd:0012::/64");
    expect(normalizeClientIp("2001:db8:abcd:12::9999")).toBe("2001:0db8:abcd:0012::/64");
    const headers = new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" });
    expect(extractClientIp(headers)).toBe("203.0.113.7");
  });

  it("validates safe admin redirect targets", () => {
    expect(safeAdminNext("/quan-tri/yeu-cau?trangthai=new")).toBe("/quan-tri/yeu-cau?trangthai=new");
    expect(safeAdminNext("/quan-tri/dang-nhap")).toBe("");
    expect(safeAdminNext("//evil.example/quan-tri")).toBe("");
    expect(safeAdminNext("https://evil.example")).toBe("");
  });

  it("routes preview recovery to its branch and never falls back to the production URL", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "organicgreen-eta.vercel.app");
    vi.stubEnv("VERCEL_BRANCH_URL", "organicgreen-git-chatbox-nghiem-thu.example.vercel.app");
    vi.stubEnv("VERCEL_URL", "");
    try {
      expect(authSiteOrigin()).toBe("https://organicgreen-git-chatbox-nghiem-thu.example.vercel.app");
      vi.stubEnv("VERCEL_BRANCH_URL", "");
      expect(authSiteOrigin()).toBeUndefined();
    } finally { vi.unstubAllEnvs(); }
  });
});
