import { beforeEach, describe, expect, it, vi } from "vitest";
import { chatSources } from "@/lib/ai-chat";
import { groundedReply } from "@/lib/ai-chat-evidence";
import { communityFeed } from "@/lib/community-data";
import { findAIDocumentExcerpts } from "@/lib/ai-documents";
import { readSections, resolveSiteContent } from "@/lib/site-content-data";

vi.mock("@/lib/data", () => ({ listProducts: async () => [] }));
vi.mock("@/lib/community-data", () => ({ communityFeed: vi.fn() }));
vi.mock("@/lib/ai-documents", () => ({ findAIDocumentExcerpts: vi.fn() }));
vi.mock("@/lib/site-content-data", async (original) => ({
  ...await original<typeof import("@/lib/site-content-data")>(), readSections: vi.fn(),
}));
vi.mock("@/lib/legacy-articles", () => ({
  legacyArticlePath: (slug: string) => `/kien-thuc/${slug}`,
  legacyArticles: [
    { title: "Chọn thiết bị nhà kho", slug: "thiet-bi-kho", date: "2025-08-01",
      body: "<p>Ghi chú lịch sử của trại. </p>".repeat(95) + "<p>Sàng phân loại hạt có lưới thép và dùng động cơ điện.</p>" },
    { title: "Đoàn chủ trại Vĩnh Phúc và Tuyên Quang tham quan nhà máy", slug: "doan-tham-quan", date: "2025-08-02",
      body: "<p>Đoàn chủ trại Vĩnh Phúc và Tuyên Quang tham quan nhà máy.</p>" },
    { title: "Tuyển dụng nhân viên tại Vĩnh Phúc", slug: "tuyen-dung", date: "2025-08-03",
      body: "<p>Thông báo tuyển dụng nhân viên tại Vĩnh Phúc.</p>" },
  ],
}));

describe("public website sources for chat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(readSections).mockImplementation(async keys => Object.fromEntries(keys.map(key => [key,
      resolveSiteContent(key, key === "contact-details" ? { content: { taxCode: "0123456789", phone: "024 0000 0123",
        backupPhone: "0980 000 001", email: "tuvan@example.invalid" }, revision: 3 } : undefined),
    ])) as Awaited<ReturnType<typeof readSections>>);
    vi.mocked(communityFeed).mockResolvedValue([]);
    vi.mocked(findAIDocumentExcerpts).mockResolvedValue([]);
  });

  it("answers how to install on iPhone from the same published guide as the page", async () => {
    const { direct } = await chatSources("Cài Organic Green trên iPhone sao vậy?", []);
    expect(direct).toMatchObject({ sources: [{ href: "/tai-ve#ios-heading" }], needsContact: false });
    expect(direct?.answer).toContain("Chia sẻ");
    expect(direct?.answer).toContain("Thêm vào Màn hình chính");
    expect(direct?.answer).not.toContain("Google Chrome");
  });

  it("finds members and milestones on the public company pages", async () => {
    const members = await chatSources("Chuỗi Organic Green có những công ty thành viên nào?", []);
    expect(members.resources).toEqual(expect.arrayContaining([
      expect.objectContaining({ href: "/gioi-thieu", excerpt: expect.stringContaining("Winfood") }),
    ]));
    const history = await chatSources("Lịch sử Nam Thành từ khi thành lập như thế nào?", []);
    expect(history.resources).toEqual(expect.arrayContaining([
      expect.objectContaining({ href: "/#gioi-thieu-trang-chu", excerpt: expect.stringContaining("2004") }),
    ]));
  });

  it("uses the public contact settings for the current tax code", async () => {
    const { direct } = await chatSources("Mã số thuế của công ty là gì?", []);
    expect(direct).toMatchObject({ answer: "Mã số thuế Organic Green: 0123456789.",
      sources: [{ href: "/lien-he#nhan-tu-van" }], needsContact: false });
  });

  it.each(["xin số đt", "tôi xin sdt để liên hệ\\", "Cho em xin số liên hệ", "Số nào để gọi tư vấn vậy?"])("answers %s with public telephone links", async (input) => {
    const { direct, recommendations } = await chatSources(input, []);
    expect(direct?.answer).toContain("024 0000 0123 hoặc 0980 000 001");
    expect(direct?.sources.map(source => source.href)).toEqual(["tel:02400000123", "tel:0980000001", "/lien-he#nhan-tu-van"]);
    expect(direct?.needsContact).toBe(false);
    expect(findAIDocumentExcerpts).not.toHaveBeenCalled();
    expect(recommendations).toEqual([]);
    expect(communityFeed).not.toHaveBeenCalled();
  });

  it("provides the requested contact channels and links", async () => {
    const { direct } = await chatSources("Cho xem email với Zalo", []);
    expect(direct?.answer).toContain("tuvan@example.invalid");
    expect(direct?.answer).not.toContain("Hotline");
    expect(direct?.sources).toEqual(expect.arrayContaining([
      expect.objectContaining({ href: "mailto:tuvan@example.invalid" }), expect.objectContaining({ title: "Nhắn Zalo" }),
    ]));
    expect((await chatSources("Hotline gọi ngoài giờ được không?", [])).direct).toBeNull();
  });

  it("suggests a relevant article and only grounds answers in an approved document", async () => {
    const quote = "Sàng phân loại hạt dùng lưới nhựa.";
    vi.mocked(findAIDocumentExcerpts).mockResolvedValue([{ title: "Tài liệu thiết bị", excerpt: quote }]);
    const { resources, hints, recommendations } = await chatSources("Sàng phân loại hạt dùng loại lưới gì?", []);
    const doc = resources.find(source => source.kind === "document")!;
    expect(recommendations).toEqual([expect.objectContaining({ href: "/kien-thuc/thiet-bi-kho", section: "knowledge" })]);
    expect(JSON.stringify(resources)).not.toContain("lưới thép");
    expect(groundedReply({ status: "answered", answer: quote, evidence: [{ id: doc.number, quote }] }, hints, resources,
      "2026-12-07")?.sources[0].title).toBe("Tài liệu thiết bị");
    expect(groundedReply({ status: "answered", answer: quote, evidence: [{ id: doc.number, quote }] }, hints,
      [{ ...doc, href: "/kien-thuc/thiet-bi-kho" }], "2026-12-07")).toBeNull();
  });

  it("lists related articles directly when a visitor asks which article to read", async () => {
    const { direct, recommendations } = await chatSources("Bài viết nào nói về sàng phân loại hạt?", []);
    expect(direct).toMatchObject({ sources: [], needsContact: false });
    expect(recommendations[0]?.href).toBe("/kien-thuc/thiet-bi-kho");
  });

  it("drops weaker matches when a much more relevant article is available", async () => {
    const { recommendations } = await chatSources("Bài viết nào nói về đoàn Vĩnh Phúc và Tuyên Quang đến tham quan?", []);
    expect(recommendations.map(article => article.href)).toEqual(["/kien-thuc/doan-tham-quan"]);
  });

  it("uses the approved public feed to recommend links without sharing post text with AI", async () => {
    vi.mocked(communityFeed).mockResolvedValue([{ id: "public-post", slug: "phoi-rom", author_name: "Tác giả mẫu", likes: 0, pinned: false,
      published_at: "2026-12-01", content: { title: "Kinh nghiệm phơi rơm", topic: "kinh-nghiem", body: "Phơi rơm ở sân thoáng. Email mẫu qa@example.invalid.", images: [], video: null } }]);
    const { resources, recommendations } = await chatSources("Cộng đồng chia sẻ kinh nghiệm phơi rơm ở đâu?", []);
    expect(communityFeed).toHaveBeenCalledWith({ limit: 24 });
    expect(recommendations).toEqual([{ section: "community", title: "Kinh nghiệm phơi rơm", href: "/cong-dong/bai-viet/phoi-rom" }]);
    expect(JSON.stringify(resources)).not.toMatch(/qa@example.invalid|Tác giả mẫu|Phơi rơm ở sân thoáng/);
  });
});
