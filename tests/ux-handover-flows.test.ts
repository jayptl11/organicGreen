import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import { revalidatePath, updateTag } from "next/cache";
import { requestConsultation,publishAllDraftProductsAction, saveLeadEmailRecipientAction, saveProductAction, updateLeadAction } from "@/app/actions";
import { GET as getAdminCounts } from "@/app/api/admin/counts/route";
import { GET as getCommunityAccount } from "@/app/api/community/account/route";
import {
  acceptInviteAction, adminSendPartnerResetAction, changePartnerPasswordAction, deleteOwnPostAction,
  partnerLogoutAction, postDecisionAction, publishAdminCommunityPostAction, requestPartnerResetAction, reviewPartnerApplicationAction, submitPartnerApplicationAction,
  submitPostAction,
} from "@/app/community-actions";
import { deleteWebsiteArticleAction, saveWebsiteArticle } from "@/app/website-article-actions";
import { readAdminCounts } from "@/lib/admin-dashboard";
import { readLeadEmailRecipients } from "@/lib/lead-email-settings";
import { adminDetailHref, adminListReturn } from "@/lib/admin-list-links";
import { signInAdmin, signOutAdmin } from "@/lib/auth";
import { safePartnerNext } from "@/lib/community";
import { partnerSession, signInPartner, signOutPartner } from "@/lib/community-auth";
import { communityFeed, communityMediaAuthor, communityPostForAdmin, partnerPost } from "@/lib/community-data";
import { demoPartnerEmail } from "@/lib/community-local";
import { partnerProfile } from "@/lib/community-profile";
import { addLead, leadForAdmin, listProductCards, productForAdmin, updateProductStatus } from "@/lib/data";
import { featuredFeed } from "@/lib/catalog";
import { demoLeads,demoUploadPath } from "@/lib/local-store";
import { publicProductTag } from "@/lib/public-product-cache";
import { readLatestPublishedWebsiteArticles } from "@/lib/website-article-data";
import { demoCreateWebsiteArticle } from "@/lib/website-article-local";
import { saveSiteSection } from "@/app/site-content-actions";
import { readSection } from "@/lib/site-content-data";
import { partnerApplicationsForAdmin } from "@/lib/partner-applications";
import { readWebsiteArticleForAdmin } from "@/lib/website-article-data";

const jar = vi.hoisted(() => new Map<string, { value: string }>());

vi.mock("next/server", async (original) => ({ ...await original<typeof import("next/server")>(), after: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (key: string) => jar.get(key),
    getAll: () => [...jar.entries()].map(([name, { value }]) => ({ name, value })),
    set: (key: string, value: string) => jar.set(key, { value }),
    delete: (key: string) => jar.delete(key),
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), unstable_cache: (callback: unknown) => callback,
}));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error("REDIRECT:" + url); } }));
vi.mock("node:sqlite", async (original) => {
  const sqlite = await original<typeof import("node:sqlite")>();
  return { ...sqlite, DatabaseSync: class extends sqlite.DatabaseSync { constructor() { super(":memory:"); } } };
});

const password = "local-fixture-2026";
const newPassword = "new-partner-password-2026";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("OG_LOCAL_DEMO", "1");
  vi.stubEnv("OG_DEMO_SESSION_SECRET", "test-session-secret");
  vi.stubEnv("OG_DEMO_PASSWORD", password);
});

afterEach(() => {
  jar.clear();
  vi.unstubAllEnvs();
});

describe("Pre-handover Community & Admin UX flows", () => {
  it("accepts a phone alone in chat and deduplicates concurrent submissions",async()=>{
    const row={submission:randomUUID(),phone:"0901234567",product_slug:"1101s",area:"Hà Nội"};
    expect((await requestConsultation({},form(row))).error).toContain("họ tên");
    expect((await requestConsultation({},form({...row,from_chat:"1",phone:"123"}))).error).toContain("điện thoại");
    const start=demoLeads().length;
    const submit=()=>requestConsultation({},form({...row,from_chat:"1"}));
    const results=await Promise.all([submit(),submit()]);
    expect(results.every(r=>r.success)).toBe(true);
    expect(demoLeads()).toHaveLength(start+1);
    expect(demoLeads().some(l=>l.name==="Khách chưa cung cấp tên" && l.message==="Khu vực: Hà Nội")).toBe(true);
  });
  it("saves hero captions and gallery order, and rejects stale revisions or duplicate slots", async () => {
    await signInAdmin("quantri@example.test", password);
    const original = await readSection("home-hero");
    const hero = { ...original.values, scene1Title: "Dinh dưỡng", consultButton: "Trao đổi cùng Nam Thành" };
    const saved = await saveSiteSection("home-hero", original.revision, form(hero));
    expect(saved).toMatchObject({ values: hero, revision: original.revision + 1 });
    expect((await readSection("home-hero")).values.scene1Title).toBe("Dinh dưỡng");
    expect(await saveSiteSection("home-hero", original.revision, form(hero))).toHaveProperty("error");
    const journey = await readSection("home-journey");
    const chapters = { ...journey.values, title2: "Trang trại liên kết", order3: "321" };
    expect(await saveSiteSection("home-journey", journey.revision, form({ ...chapters, order3: "113" }))).toHaveProperty("error");
    expect(await saveSiteSection("home-journey", journey.revision, form(chapters)))
      .toMatchObject({ values: chapters, revision: journey.revision + 1 });
  });

  it("takes only the five newest published market posts, independently of knowledge posts and drafts", async () => {
    for (const [slug, category, date, published] of [
      ["market-oldest", "thong-tin-thi-truong", "2029-12-29", true],
      ["market-fifth", "thong-tin-thi-truong", "2029-12-30", true],
      ["market-fourth", "thong-tin-thi-truong", "2029-12-31", true],
      ["market-earlier", "thong-tin-thi-truong", "2030-01-01", true],
      ["market-latest", "thong-tin-thi-truong", "2030-01-03", true],
      ["market-middle", "thong-tin-thi-truong", "2030-01-02", true],
      ["market-draft", "thong-tin-thi-truong", "2030-01-04", false],
      ["knowledge-latest", "kien-thuc", "2030-01-05", true],
    ] as const) {
      demoCreateWebsiteArticle(randomUUID(), slug, { title: slug, category, excerpt: "", body: "<p>Nội dung thử.</p>", image: null }, date, published);
    }
    expect((await readLatestPublishedWebsiteArticles("thong-tin-thi-truong")).map(post => post.slug))
      .toEqual(["market-latest", "market-middle", "market-earlier", "market-fourth", "market-fifth"]);
  });

  it("allows only admins to set or turn off consultation email notifications", async () => {
    vi.stubEnv("OG_LEAD_NOTIFY_EMAIL", "fallback@example.test");
    await signInPartner(demoPartnerEmail, password);
    await expect(saveLeadEmailRecipientAction({}, form({ recipient: "staff@example.test" }))).rejects.toThrow("REDIRECT:/quan-tri/dang-nhap");
    await signInAdmin("quantri@example.test", password);
    await expect(saveLeadEmailRecipientAction({}, form({ recipient: "invalid" }))).resolves.toHaveProperty("error");
    await expect(saveLeadEmailRecipientAction({}, form({ recipient: "staff@example.test" }))).resolves.toHaveProperty("success", true);
    expect(await readLeadEmailRecipients()).toEqual(["staff@example.test"]);
    await expect(saveLeadEmailRecipientAction({}, form({ recipient: "" }))).resolves.toHaveProperty("success", true);
    expect(await readLeadEmailRecipients()).toEqual([]);
  });

  it("surfaces new featured feed in its animal group and replaces hidden products", async () => {
    await signInAdmin("quantri@example.test", password);
    const fields = { code: "ZZTEST1", name: "Cám dùng thử", category: "thuc-an", animal: "heo",
      stage: "Tập ăn", status: "published", image_slots: "[]" };
    await expect(saveProductAction({}, form({ ...fields, featured_rank: "0" }))).resolves.toHaveProperty("error");
    await expect(saveProductAction({}, form({ ...fields, featured_rank: "1" }))).rejects.toThrow("REDIRECT:");
    const feed = async () => (await listProductCards("thuc-an")).filter(item => item.animal === "heo");
    const selected = featuredFeed(await feed());
    expect(selected).toHaveLength(3);
    expect(selected[0]).toMatchObject({code: fields.code, featured_rank: 1});
    const item = await productForAdmin(selected[0].id);
    expect(await updateProductStatus(item!.id, "hidden", item!.updated_at)).toBe(true);
    const updated = featuredFeed(await feed());
    expect(updated).toHaveLength(3);
    expect(updated.some(product => product.code === fields.code)).toBe(false);
  });

  it("revalidates public product routes and sitemap on save while preserving admin auth, overwrite guard and return link", async () => {
    vi.mocked(updateTag).mockClear();
    vi.mocked(revalidatePath).mockClear();

    const baseFields = {
      code: "ZZCACHE1",
      name: "Cám kiểm tra cache công khai",
      category: "thuc-an",
      animal: "heo",
      stage: "Tập ăn",
      status: "published",
      image_slots: "[]",
      ve: "/quan-tri/san-pham?danhmuc=thuc-an",
    };

    await expect(saveProductAction({}, form(baseFields))).rejects.toThrow("REDIRECT:/quan-tri/dang-nhap");
    expect(updateTag).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();

    await signInAdmin("quantri@example.test", password);

    await expect(saveProductAction({}, form({ ...baseFields, name: "" }))).resolves.toHaveProperty("error");
    expect(updateTag).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();

    await expect(saveProductAction({}, form(baseFields)))
      .rejects.toThrow("REDIRECT:/quan-tri/san-pham?danhmuc=thuc-an&da-luu=1");

    expect(updateTag).toHaveBeenCalledWith(publicProductTag);
    expect(revalidatePath).toHaveBeenCalledWith("/quan-tri");
    expect(revalidatePath).toHaveBeenCalledWith("/quan-tri/san-pham");
    expect(revalidatePath).toHaveBeenCalledWith("/");
    expect(revalidatePath).toHaveBeenCalledWith("/san-pham");
    expect(revalidatePath).toHaveBeenCalledWith("/san-pham/[slug]", "page");
    expect(revalidatePath).toHaveBeenCalledWith("/sitemap.xml");

    const created = (await listProductCards("thuc-an")).find(item => item.code === "ZZCACHE1");
    expect(created).toBeTruthy();
    const saved = await productForAdmin(created!.id);
    expect(saved).toBeTruthy();

    vi.mocked(updateTag).mockClear();
    vi.mocked(revalidatePath).mockClear();

    await expect(saveProductAction({}, form({
      ...baseFields,
      id: saved!.id,
      updated_at: "2020-01-01T00:00:00.000Z",
      name: "Bản ghi đè cũ",
    }))).resolves.toHaveProperty("error");
    expect(updateTag).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();

    await expect(saveProductAction({}, form({
      ...baseFields,
      id: saved!.id,
      updated_at: saved!.updated_at,
      name: "Cám kiểm tra cache công khai bản 2",
    }))).rejects.toThrow("REDIRECT:/quan-tri/san-pham?danhmuc=thuc-an&da-luu=1");

    expect(updateTag).toHaveBeenCalledWith(publicProductTag);
    expect(revalidatePath).toHaveBeenCalledWith("/");
    expect(revalidatePath).toHaveBeenCalledWith("/san-pham");
    expect(revalidatePath).toHaveBeenCalledWith("/san-pham/[slug]", "page");
    expect(revalidatePath).toHaveBeenCalledWith("/sitemap.xml");
    expect((await productForAdmin(saved!.id))?.name).toBe("Cám kiểm tra cache công khai bản 2");
  });

  it("revalidates product detail page when bulk-publishing drafts and skips cache invalidation when no drafts exist", async () => {
    vi.mocked(updateTag).mockClear();
    vi.mocked(revalidatePath).mockClear();

    await expect(publishAllDraftProductsAction({})).rejects.toThrow("REDIRECT:/quan-tri/dang-nhap");
    expect(updateTag).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();

    await signInAdmin("quantri@example.test", password);

    await expect(publishAllDraftProductsAction({})).resolves.toEqual({
      success: true,
      message: "Không còn sản phẩm nháp nào.",
    });
    expect(updateTag).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();

    await expect(saveProductAction({}, form({
      code: "ZZDRAFT1",
      name: "Cám nháp chờ công khai hàng loạt",
      category: "thuc-an",
      animal: "heo",
      stage: "Tập ăn",
      status: "draft",
      image_slots: "[]",
    }))).rejects.toThrow("REDIRECT:/quan-tri/san-pham?da-luu=1");

    vi.mocked(updateTag).mockClear();
    vi.mocked(revalidatePath).mockClear();

    await expect(publishAllDraftProductsAction({})).resolves.toEqual({
      success: true,
      message: "Đã bật công khai 1 sản phẩm nháp.",
    });
    expect(updateTag).toHaveBeenCalledWith(publicProductTag);
    expect(revalidatePath).toHaveBeenCalledWith("/quan-tri");
    expect(revalidatePath).toHaveBeenCalledWith("/quan-tri/san-pham");
    expect(revalidatePath).toHaveBeenCalledWith("/");
    expect(revalidatePath).toHaveBeenCalledWith("/san-pham");
    expect(revalidatePath).toHaveBeenCalledWith("/san-pham/[slug]", "page");
    expect(revalidatePath).toHaveBeenCalledWith("/sitemap.xml");
    expect((await listProductCards("thuc-an")).some(item => item.code === "ZZDRAFT1")).toBe(true);

    vi.mocked(updateTag).mockClear();
    vi.mocked(revalidatePath).mockClear();

    await expect(publishAllDraftProductsAction({})).resolves.toEqual({
      success: true,
      message: "Không còn sản phẩm nháp nào.",
    });
    expect(updateTag).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("normalizes image views to photo for non-feed categories on server while keeping feed bag views and server file checks", async () => {
    await signInAdmin("quantri@example.test", password);
    const tinyPng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
      0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
      0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
      0x44, 0xae, 0x42, 0x60, 0x82,
    ]);
    const uploadedPaths: string[] = [];

    try {
      const fakeForm = form({
        code: "ZZIMGFAIL",
        name: "Ảnh giả mạo",
        category: "thu-y",
        status: "draft",
        image_slots: JSON.stringify([{ previous: null, view: "photo" }]),
      });
      fakeForm.set("product_image_0", new File(["not-a-png"], "fake.png", { type: "image/png" }));
      await expect(saveProductAction({}, fakeForm)).resolves.toEqual({ error: "Chọn ảnh PNG, JPEG hoặc WebP." });

      const vetForm = form({
        code: "ZZVET1",
        name: "Thuốc thú y thử nghiệm",
        category: "thu-y",
        status: "published",
        image_slots: JSON.stringify([{ previous: null, view: "front" }]),
      });
      vetForm.set("product_image_0", new File([tinyPng], "thuoc.png", { type: "image/png" }));
      await expect(saveProductAction({}, vetForm)).rejects.toThrow("REDIRECT:/quan-tri/san-pham?da-luu=1");

      const vetCard = (await listProductCards("thu-y")).find(item => item.code === "ZZVET1");
      expect(vetCard).toBeTruthy();
      const vetProduct = await productForAdmin(vetCard!.id);
      expect(vetProduct?.images).toHaveLength(1);
      expect(vetProduct?.images?.[0]?.view).toBe("photo");
      if (vetProduct?.images?.[0]?.url.startsWith("/anh-san-pham/")) {
        uploadedPaths.push(demoUploadPath(vetProduct.images[0].url.slice("/anh-san-pham/".length)));
      }

      const feedForm = form({
        code: "ZZFEEDBAG1",
        name: "Cám bao hai mặt thử nghiệm",
        category: "thuc-an",
        animal: "heo",
        stage: "Tập ăn",
        status: "published",
        image_slots: JSON.stringify([{ previous: null, view: "front" }, { previous: null, view: "back" }]),
      });
      feedForm.set("product_image_0", new File([tinyPng], "mat-truoc.png", { type: "image/png" }));
      feedForm.set("product_image_1", new File([tinyPng], "mat-sau.png", { type: "image/png" }));
      await expect(saveProductAction({}, feedForm)).rejects.toThrow("REDIRECT:/quan-tri/san-pham?da-luu=1");

      const feedCard = (await listProductCards("thuc-an")).find(item => item.code === "ZZFEEDBAG1");
      expect(feedCard).toBeTruthy();
      const feedProduct = await productForAdmin(feedCard!.id);
      expect(feedProduct?.images?.map(image => image.view)).toEqual(["front", "back"]);
      for (const img of feedProduct?.images ?? []) {
        if (img.url.startsWith("/anh-san-pham/")) {
          uploadedPaths.push(demoUploadPath(img.url.slice("/anh-san-pham/".length)));
        }
      }

      const switchToTech = form({
        id: feedProduct!.id,
        updated_at: feedProduct!.updated_at,
        code: feedProduct!.code,
        name: feedProduct!.name,
        category: "cong-nghe",
        animal: "",
        stage: "",
        status: "published",
        image_slots: JSON.stringify([{ previous: 0, view: "front" }, { previous: 1, view: "back" }]),
      });
      await expect(saveProductAction({}, switchToTech)).rejects.toThrow("REDIRECT:/quan-tri/san-pham?da-luu=1");

      const converted = await productForAdmin(feedProduct!.id);
      expect(converted?.category).toBe("cong-nghe");
      expect(converted?.images?.map(image => image.view)).toEqual(["photo", "photo"]);
    } finally {
      await Promise.allSettled(uploadedPaths.map(filePath => unlink(filePath)));
    }
  });

  it("uses the existing admin session in Community without creating a partner session", async () => {
    expect(await (await getCommunityAccount()).json()).toBeNull();
    await signInAdmin("quantri@example.test", password);
    expect(await partnerSession()).toBeNull();
    const account = await getCommunityAccount();
    expect(account.headers.get("cache-control")).toBe("private, no-store");
    expect(await account.json()).toEqual({ id: expect.any(String), displayName: "Organic Green", avatar: null, admin: true });
    await expect(partnerLogoutAction()).rejects.toThrow("REDIRECT:/cong-dong?phien=dang-xuat");
    expect(await (await getCommunityAccount()).json()).toBeNull();
    expect((await getAdminCounts()).status).toBe(401);
    await signInPartner(demoPartnerEmail, password);
    expect(await (await getCommunityAccount()).json()).not.toHaveProperty("admin");
  });

  it("allows admins without a partner profile to publish and edit official posts", async () => {
    const id = randomUUID();
    const publish = (revision: string, body: string) => publishAdminCommunityPostAction({}, form({
      id, revision, title: "Thông báo chính thức", body, topic: "nhat-ky",
    }));
    await signInPartner(demoPartnerEmail, password);
    await expect(publish("0", "Nội dung thử")).rejects.toThrow("REDIRECT:/quan-tri/dang-nhap");
    await signOutPartner();
    await signInAdmin("quantri@example.test", password);
    expect(await partnerSession()).toBeNull();
    await expect(publish("0", "Nội dung đầu")).rejects.toThrow(`REDIRECT:/quan-tri/kiem-duyet/${id}?da-luu=1`);
    const post = await communityPostForAdmin(id);
    expect(post).toMatchObject({ review_state: "approved", revision: 1, pending: null });
    expect(post?.admin_author_id).toBeTruthy();
    await expect(publish("1", "Nội dung cập nhật")).rejects.toThrow(`REDIRECT:/quan-tri/kiem-duyet/${id}?da-luu=1`);
    await expect(publish("1", "Nội dung cũ")).resolves.toHaveProperty("error");
    const publicPost = (await communityFeed({ slug: post!.slug }))[0];
    expect(publicPost).toMatchObject({ author_name: "Organic Green", author_id: null, content: { body: "Nội dung cập nhật", official: true } });
    expect(publicPost.content.ai_generated).toBeUndefined();
    expect(publicPost).not.toHaveProperty("admin_author_id");
    expect(await communityMediaAuthor(id, randomUUID() + ".mp4", "video")).toBeNull();
  });

  it("prevents an official edit from overwriting a partner post", async () => {
    const partnerPost = (await communityFeed({ limit: 5 })).find(item => item.author_id);
    expect(partnerPost).toBeTruthy();
    await signInAdmin("quantri@example.test", password);
    const original = await communityPostForAdmin(partnerPost!.id);
    await expect(publishAdminCommunityPostAction({}, form({
      id: partnerPost!.id, revision: String(original!.revision), body: "Thay nội dung", topic: "nhat-ky",
    }))).resolves.toHaveProperty("error");
    expect((await communityPostForAdmin(partnerPost!.id))?.approved).toEqual(original!.approved);
  });

  it("keeps product filter and page while constraining return targets to the intended list", () => {
    const root = "/quan-tri/san-pham";
    const list = root + "?q=1101S&trangthai=draft&trang=2";
    const target = new URL(adminDetailHref(root + "/item", list), "https://example.test");
    expect(adminListReturn(target.searchParams.get("ve") || "", root)).toBe(list);
    expect(adminListReturn("https://outside.test/quan-tri/san-pham?q=1101S", root)).toBe(root);
    expect(adminListReturn("/quan-tri/doi-tac?q=1101S", root)).toBe(root);
  });

  it("keeps sidebar badge data private and available to an authenticated admin", async () => {
    const guest = await getAdminCounts();
    expect(guest.status).toBe(401);
    expect(guest.headers.get("cache-control")).toBe("private, no-store");
    await signInPartner(demoPartnerEmail, password);
    expect((await getAdminCounts()).status).toBe(401);
    await signInAdmin("quantri@example.test", password);
    const admin = await getAdminCounts();
    expect(admin.status).toBe(200);
    expect(admin.headers.get("cache-control")).toBe("private, no-store");
    expect(await admin.json()).toMatchObject({ newLeads: expect.any(Number), pendingPosts: expect.any(Number) });
  });

  it("validates safe partner redirect paths", () => {
    expect(safePartnerNext("/cong-dong")).toBe("/cong-dong");
    expect(safePartnerNext("/cong-dong/ho-so")).toBe("/cong-dong/ho-so");
    expect(safePartnerNext("/cong-dong/dang-nhap")).toBe("");
    expect(safePartnerNext("//evil.test/cong-dong")).toBe("");
    expect(safePartnerNext("/quan-tri")).toBe("");
  });

  it("opens active partner profiles publicly without exposing email", async () => {
    const feed = await communityFeed({ limit: 5 });
    expect(feed.length).toBeGreaterThan(0);
    const authorId = feed[0].author_id!;
    const publicView = await partnerProfile(authorId);
    expect(publicView).not.toBeNull();
    expect(publicView?.privateView).toBe(false);
    expect(publicView?.profile.email).toBe("");
    expect(publicView?.profile.display_name).toBe("Đối tác minh họa");

    await signInPartner(demoPartnerEmail, password);
    const ownerView = await partnerProfile(authorId);
    expect(ownerView?.privateView).toBe(true);
    expect(ownerView?.profile.email).toBe(demoPartnerEmail);
  });

  it("supports partner self-service forgot password, admin-sent reset, and password change", async () => {
    const forgot = await requestPartnerResetAction({}, form({ email: demoPartnerEmail }));
    expect(forgot.inviteLink).toContain("type=recovery");
    const token = new URLSearchParams(new URL(forgot.inviteLink!, "https://example.test").hash.slice(1)).get("token_hash")!;
    await expect(acceptInviteAction({}, form({ token, type: "recovery", password: newPassword, confirm_password: newPassword })))
      .rejects.toThrow("REDIRECT:/cong-dong/bai-cua-toi");
    expect(await partnerSession()).toMatchObject({ email: demoPartnerEmail, status: "active" });

    const changed = await changePartnerPasswordAction({}, form({
      current_password: newPassword,
      new_password: "rotated-password-2026",
      confirm_password: "rotated-password-2026",
    }));
    expect(changed.message).toContain("thành công");
    await signOutPartner();
    expect(await signInPartner(demoPartnerEmail, "rotated-password-2026")).toBe("partner");

    const partner = await partnerSession();
    // Restore original demo password so subsequent tests in this shared in-memory DB can sign in cleanly.
    await changePartnerPasswordAction({}, form({
      current_password: "rotated-password-2026",
      new_password: password,
      confirm_password: password,
    }));
    await signOutPartner();
    await signInAdmin("quantri@example.test", password);
    const adminReset = await adminSendPartnerResetAction({}, form({ id: partner!.user_id }));
    expect(adminReset.inviteLink).toContain("type=recovery");
  });

  it("allows declined applicants to re-apply and admins to re-approve declined applications", async () => {
    const email = "reapply-farm@example.test";
    await submitPartnerApplicationAction({}, form({ name: "Trại Cũ", email, phone: "0911111111", farm_name: "Trại 1" }));
    await signInAdmin("quantri@example.test", password);
    const first = (await partnerApplicationsForAdmin())?.find((a) => a.email === email);
    expect(first?.status).toBe("pending");
    await reviewPartnerApplicationAction({}, form({ id: first!.id, decision: "declined" }));

    // Re-applying with same email resets status to pending with updated info
    await signOutAdmin();
    await submitPartnerApplicationAction({}, form({ name: "Trại Mới", email, phone: "0922222222", farm_name: "Trại 2" }));
    await signInAdmin("quantri@example.test", password);
    const refreshed = (await partnerApplicationsForAdmin())?.find((a) => a.email === email);
    expect(refreshed).toMatchObject({ status: "pending", display_name: "Trại Mới", phone: "0922222222" });

    // Decline again, then admin can directly re-approve
    await reviewPartnerApplicationAction({}, form({ id: refreshed!.id, decision: "declined" }));
    const reapproved = await reviewPartnerApplicationAction({}, form({ id: refreshed!.id, decision: "reapprove" }));
    expect(reapproved.inviteLink).toBeTruthy();
  });

  it("allows partners to withdraw their own posts and preserves visibility when approving edits", async () => {
    await signInPartner(demoPartnerEmail, password);
    const partner = (await partnerSession())!;
    const postId = randomUUID();
    await expect(submitPostAction({}, form({ id: postId, revision: "0", title: "Bài nháp rút", body: "Nội dung thử", topic: "nhat-ky" })))
      .rejects.toThrow("REDIRECT:/cong-dong/bai-cua-toi?da-gui=1");
    const pendingPost = await partnerPost(partner.user_id, postId);
    expect(pendingPost?.review_state).toBe("pending");

    const del = await deleteOwnPostAction({}, form({ id: postId, revision: String(pendingPost!.revision) }));
    expect(del.message).toBe("Đã xóa bài viết.");
    expect(await partnerPost(partner.user_id, postId)).toBeNull();

    // Approving an edited post preserves an administrator's hide decision.
    const secondId = randomUUID();
    await expect(submitPostAction({}, form({ id: secondId, revision: "0", title: "Bài ẩn sửa lại", body: "Bản 1", topic: "nhat-ky" })))
      .rejects.toThrow("REDIRECT:/cong-dong/bai-cua-toi?da-gui=1");
    await signInAdmin("quantri@example.test", password);
    await postDecisionAction({}, form({ id: secondId, revision: "1", decision: "approve" }));
    await postDecisionAction({}, form({ id: secondId, revision: "2", decision: "hide" }));
    await expect(submitPostAction({}, form({ id: secondId, revision: "3", title: "Bài ẩn sửa lại", body: "Bản 2", topic: "nhat-ky" })))
      .rejects.toThrow("REDIRECT:/cong-dong/bai-cua-toi?da-gui=1");
    await postDecisionAction({}, form({ id: secondId, revision: "4", decision: "approve" }));
    const finalPost = await partnerPost(partner.user_id, secondId);
    expect(finalPost?.hidden).toBe(true);
    expect(finalPost?.review_state).toBe("approved");
  });

  it("fixes publish redirect flag, allows deleting draft website articles, saves lead notes, and aggregates admin counts", async () => {
    await signInAdmin("quantri@example.test", password);
    const publishedId = randomUUID();
    await expect(saveWebsiteArticle({}, form({
      id: publishedId, revision: "0", title: "Bài xuất bản ngay", category: "kien-thuc",
      excerpt: "Tóm tắt", body: "<p>Nội dung bài viết đầy đủ</p>", publish_after_save: "1",
    }))).rejects.toThrow(`REDIRECT:/quan-tri/bai-viet/${publishedId}?da-luu=xuat-ban`);

    // Published article cannot be deleted directly
    const pubArt = await readWebsiteArticleForAdmin(publishedId);
    expect(await deleteWebsiteArticleAction({}, form({ id: publishedId, revision: String(pubArt!.revision) })))
      .toHaveProperty("error");

    // Draft article can be deleted
    const draftId = randomUUID();
    await expect(saveWebsiteArticle({}, form({
      id: draftId, revision: "0", title: "Bài nháp cần xóa", category: "kien-thuc",
      excerpt: "", body: "<p>Nháp</p>",
    }))).rejects.toThrow(`REDIRECT:/quan-tri/bai-viet/${draftId}?da-luu=1`);
    const draftArt = await readWebsiteArticleForAdmin(draftId);
    await expect(deleteWebsiteArticleAction({}, form({ id: draftId, revision: String(draftArt!.revision) })))
      .rejects.toThrow("REDIRECT:/quan-tri/bai-viet?da-xoa=1");
    expect(await readWebsiteArticleForAdmin(draftId)).toBeNull();

    // Lead notes + dashboard counts
    await addLead({ name: "Anh Nam", phone: "0988777666", product_id: null, product_label: "1101S", message: "Hỏi giá" }, randomUUID());
    const counts = await readAdminCounts();
    expect(counts.newLeads).toBeGreaterThanOrEqual(1);

    const publishDrafts = await publishAllDraftProductsAction({});
    expect(publishDrafts.success).toBe(true);

    // Update lead with notes
    const { listLeads } = await import("@/lib/data");
    const leads = await listLeads("new");
    const lead = leads.find((l) => l.phone === "0988777666")!;
    const updated = await updateLeadAction({}, form({ id: lead.id, status: "contacted", notes: "Đã gọi tư vấn cám 1101S" }));
    expect(updated.success).toBe(true);
    const savedLead = await leadForAdmin(lead.id);
    expect(savedLead?.status).toBe("contacted");
    expect(savedLead?.notes).toBe("Đã gọi tư vấn cám 1101S");

    await expect(updateLeadAction({}, form({ id: lead.id, notes: "Hẹn gọi lại thứ Sáu" }))).resolves.toEqual({ success: true });
    expect(await leadForAdmin(lead.id)).toMatchObject({ status: "contacted", notes: "Hẹn gọi lại thứ Sáu" });
    await expect(updateLeadAction({}, form({ id: lead.id, notes: "a".repeat(1001) }))).resolves.toHaveProperty("error");
    await expect(updateLeadAction({}, form({ id: lead.id, status: "won" }))).resolves.toEqual({ success: true });
    expect(await leadForAdmin(lead.id)).toMatchObject({ status: "won", notes: "Hẹn gọi lại thứ Sáu" });
    await expect(updateLeadAction({}, form({ id: lead.id, notes: "" }))).resolves.toEqual({ success: true });
    expect(await leadForAdmin(lead.id)).toMatchObject({ status: "won", notes: "" });
  });

  it("reports an inline body error for an empty article and still allows saving it as a draft", async () => {
    await signInAdmin("quantri@example.test", password);
    const id = randomUUID();
    const input = { id, revision: "0", title: "Bài chưa có nội dung", category: "kien-thuc", excerpt: "", body: "<p></p>" };
    await expect(saveWebsiteArticle({}, form({ ...input, publish_after_save: "1" })))
      .resolves.toEqual({ bodyError: "Nhập nội dung bài viết trước khi xuất bản." });
    expect(await readWebsiteArticleForAdmin(id)).toBeNull();
    await expect(saveWebsiteArticle({}, form(input))).rejects.toThrow(`REDIRECT:/quan-tri/bai-viet/${id}?da-luu=1`);
    expect((await readWebsiteArticleForAdmin(id))?.status).toBe("draft");
  });
});
