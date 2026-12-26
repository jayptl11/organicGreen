import { afterEach, describe, expect, it, vi } from "vitest";
import { completeAdminResetAction, requestAdminResetAction, requestConsultation } from "@/app/actions";
import { addLead } from "@/lib/data";
import { notifyLeadByEmail } from "@/lib/lead-notify";
import { after } from "next/server";
import { readFileSync } from "node:fs";

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(), verifyOtp: vi.fn(), signOut: vi.fn(), updateUser: vi.fn(), rpc: vi.fn(), recipient: vi.fn(),
}));

vi.mock("next/server", async original => ({ ...await original<typeof import("next/server")>(), after: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn((url: string) => { throw new Error("REDIRECT:" + url); }) }));
vi.mock("@/lib/supabase", () => ({
  authenticatedDatabase: async () => ({ auth, rpc: auth.rpc }),
  authenticatedUser: vi.fn(),
  serviceDatabase: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: auth.recipient }) }) }) }),
}));
vi.mock("@/lib/public-form-limit", () => ({ acceptPublicForm: async () => true }));
vi.mock("@/lib/data", async original => ({ ...await original<typeof import("@/lib/data")>(), addLead: vi.fn() }));

function lead() {
  const form = new FormData();
  form.set("submission", "77cd3909-514b-42b5-ad1b-6c2529df1e7e");
  form.set("name", "Khách QA");
  form.set("phone", "0900000198");
  form.set("product_label", "1101S");
  form.set("message", "Nội dung kiểm thử <QA>");
  return form;
}

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("QA consultation email", () => {
  it.each(["12345678", "1234567890", "091234567", "+84 0912 345 678", "0123456789"])("rejects invalid consultation number %s before saving", async phone => {
    const data = lead();
    data.set("phone", phone);
    expect(await requestConsultation({}, data)).toEqual({ error: "Nhập số điện thoại Việt Nam hợp lệ." });
    expect(addLead).not.toHaveBeenCalled();
    expect(after).not.toHaveBeenCalled();
  });

  it.each([["0329 288 316", "+84329288316"], ["+84 329 288 316", "+84329288316"], ["024 3752 2782", "+842437522782"]])("normalizes valid consultation number %s", async (phone, saved) => {
    const data = lead();
    data.set("phone", phone);
    vi.mocked(addLead).mockResolvedValue(true);
    expect(await requestConsultation({}, data)).toEqual({ success: true });
    expect(addLead).toHaveBeenCalledWith(expect.objectContaining({ phone: saved }), expect.any(String));
  });

  it("schedules one email after recording a new consultation", async () => {
    vi.stubEnv("RESEND_API_KEY", "qa-resend-fixture");
    vi.stubEnv("OG_LEAD_NOTIFY_EMAIL", "qa@example.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("OG_LEAD_NOTIFY_FROM", "Organic Green QA <sender@example.test>");
    vi.stubEnv("OG_SITE_URL", "https://mail-qa.example.test");
    vi.stubEnv("VERCEL_ENV", "production");
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const notifications: (() => Promise<void>)[] = [];
    vi.mocked(after).mockImplementation(callback => { notifications.push(callback as () => Promise<void>); });
    vi.mocked(addLead).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await requestConsultation({}, lead())).toEqual({ success: true });
    expect(await requestConsultation({}, lead())).toEqual({ success: true });
    expect(notifications).toHaveLength(1);
    expect(fetch).not.toHaveBeenCalled();
    await notifications[0]();
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    const payload = JSON.parse(options.body);
    expect(payload).toMatchObject({
      from: "Organic Green QA <sender@example.test>", to: ["qa@example.test"],
      text: expect.stringContaining("1101S"), html: expect.stringContaining("&lt;QA&gt;"),
    });
    expect(payload.html).toContain('https://mail-qa.example.test/assets/organic-green.png');
    expect(payload.html).toContain('https://mail-qa.example.test/quan-tri/yeu-cau');
    expect(payload.html).toContain("Facebook Messenger");
  });

  it("skips a real provider call when Resend has no configured sender", async () => {
    vi.stubEnv("RESEND_API_KEY", "qa-resend-fixture");
    vi.stubEnv("OG_LEAD_NOTIFY_EMAIL", "qa@example.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("OG_LEAD_NOTIFY_FROM", "");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await notifyLeadByEmail({ name: "Khách QA", phone: "0900000198", product_id: null, product_label: null, message: null });
      expect(fetch).not.toHaveBeenCalled();
      expect(warning).toHaveBeenCalledWith("organic_green_lead_email_missing_sender");
    } finally { warning.mockRestore(); }
  });

  it("uses the admin-configured recipient and stops mailing if explicitly turned off", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qa.example.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "qa-publishable-key");
    vi.stubEnv("SUPABASE_SECRET_KEY", "qa-server-key");
    vi.stubEnv("RESEND_API_KEY", "qa-resend-fixture");
    vi.stubEnv("OG_LEAD_NOTIFY_EMAIL", "legacy@example.test");
    vi.stubEnv("OG_LEAD_NOTIFY_FROM", "Organic Green QA <sender@example.test>");
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const input = { name: "Khách QA", phone: "0900000198", product_id: null, product_label: null, message: null };
    auth.recipient.mockResolvedValueOnce({ data: { recipient: "staff@example.test" }, error: null });
    await notifyLeadByEmail(input);
    expect(JSON.parse(fetch.mock.calls[0][1].body).to).toEqual(["staff@example.test"]);
    auth.recipient.mockResolvedValueOnce({ data: { recipient: null }, error: null });
    await notifyLeadByEmail(input);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("Supabase email templates", () => {
  it("explains the OTP expiry and keeps the invite and recovery token URLs", () => {
    const read = (name: string) => readFileSync(`supabase/templates/community-${name}.html`, "utf8");
    const signup = read("signup");
    const invite = read("invite");
    const recovery = read("recovery");
    expect(signup).toContain("Mã hết hạn sau 5 phút kể từ lúc gửi");
    expect(signup).toContain("{{ .Token }}");
    expect(invite).toContain('{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type=invite');
    expect(recovery).toContain('{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type=recovery');
    for (const html of [signup, invite, recovery]) {
      expect(html).toContain('{{ .SiteURL }}/assets/organic-green.png');
      expect(html).toContain("Facebook Messenger");
    }
  });
});

describe("QA admin password reset", () => {
  it("requests recovery to the QA branch and rotates the password after checking the admin role", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "organicgreen-eta.vercel.app");
    vi.stubEnv("VERCEL_BRANCH_URL", "organicgreen-git-chatbox-nghiem-thu.example.vercel.app");
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    auth.verifyOtp.mockResolvedValue({ data: { user: { id: "admin-fixture" } }, error: null });
    auth.rpc.mockResolvedValue({ data: true, error: null });
    auth.updateUser.mockResolvedValue({ error: null });
    const request = new FormData();
    request.set("email", "qa-admin@example.test");
    expect((await requestAdminResetAction({}, request)).success).toBe(true);
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("qa-admin@example.test", {
      redirectTo: "https://organicgreen-git-chatbox-nghiem-thu.example.vercel.app/quan-tri/dat-mat-khau",
    });
    const reset = new FormData();
    reset.set("token", "qa-recovery-fixture");
    reset.set("password", "qa-new-password");
    reset.set("confirm_password", "qa-new-password");
    await expect(completeAdminResetAction({}, reset)).rejects.toThrow("REDIRECT:/quan-tri");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ type: "recovery", token_hash: "qa-recovery-fixture" });
    expect(auth.rpc).toHaveBeenCalledWith("is_og_admin");
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "qa-new-password" });
  });

  it("rejects a user without the admin role before changing credentials", async () => {
    auth.verifyOtp.mockResolvedValue({ data: { user: { id: "partner-fixture" } }, error: null });
    auth.rpc.mockResolvedValue({ data: false, error: null });
    const reset = new FormData();
    reset.set("token", "qa-non-admin-recovery-fixture");
    reset.set("password", "qa-new-password");
    reset.set("confirm_password", "qa-new-password");
    expect(await completeAdminResetAction({}, reset)).toMatchObject({ error: expect.stringContaining("không có quyền quản trị") });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
});
