import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { acceptInviteAction, commentAction, partnerLoginAction, registerCommunityAction, requestPartnerResetAction } from "@/app/community-actions";
import { acceptPartnerInvite, partnerSession } from "@/lib/community-auth";

const test = vi.hoisted(() => ({
  user: vi.fn(), signUp: vi.fn(), resend: vi.fn(), verifyOtp: vi.fn(),
  emailStatus: vi.fn(), resetPassword: vi.fn(),
  signInWithPassword: vi.fn(), signOut: vi.fn(), partner: vi.fn(), updateUser: vi.fn(), getUser: vi.fn(),
  cookies: new Map<string, string>(),
  addComment: vi.fn(), review: vi.fn(), rateLimit: vi.fn(),
}));

vi.mock("@/lib/config", () => ({
  authSiteOrigin: () => undefined, localDemo: () => false,
  supabaseConnection: () => ({ url: "https://db.example.test", key: "test-public-key" }),
}));
vi.mock("@/lib/supabase", () => ({
  authenticatedUser: test.user,
  authenticatedDatabase: async () => ({
    auth: { signUp: test.signUp, resend: test.resend, verifyOtp: test.verifyOtp, signInWithPassword: test.signInWithPassword,
      signOut: test.signOut, updateUser: test.updateUser, getUser: test.getUser, resetPasswordForEmail: test.resetPassword },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: test.partner }) }) }),
  }),
  serviceDatabase: () => ({
    rpc: test.emailStatus,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: test.partner }) }) }),
  }),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => ({ value: test.cookies.get(name) }),
    set: (name: string, value: string) => test.cookies.set(name, value),
  }),
}));
vi.mock("@/lib/community-data", async (original) => ({
  ...await original<typeof import("@/lib/community-data")>(), addCommunityComment: test.addComment,
}));
vi.mock("@/lib/ai-moderation", () => ({ scheduleAIReview: test.review }));
vi.mock("@/lib/public-form-limit", () => ({ acceptPublicForm: test.rateLimit }));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(), updateTag: vi.fn(), unstable_cache: (callback: unknown) => callback,
}));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url); } }));

const user = { id: "00000000-0000-4000-8000-000000000200", email_confirmed_at: "2026-12-17T00:00:00Z",
  user_metadata: { community_display_name: "Nguyễn A" } };
const post = "00000000-0000-4000-8000-000000000201";
const email = "member@example.test";
const next = "/cong-dong/bai-viet/bai-mau#binh-luan";
const registration = { email, name: "Nguyễn A", full_name: "Nguyễn Văn A", phone: "0912 345 678" };

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.stubEnv("OG_COMMUNITY_OTP_ENABLED", "1");
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-private-key");
  vi.stubEnv("OG_SITE_URL", "https://organic.example.test");
  test.user.mockResolvedValue(null);
  test.partner.mockResolvedValue({ data: null, error: null });
  test.rateLimit.mockResolvedValue(true);
  test.emailStatus.mockResolvedValue({ data: "new", error: null });
});

it("keeps public registration unavailable until email delivery is configured", async () => {
  vi.stubEnv("OG_COMMUNITY_OTP_ENABLED", "0");
  expect(await registerCommunityAction({}, form(registration))).toHaveProperty("error");
  expect(test.signUp).not.toHaveBeenCalled();
});

afterEach(() => {
  test.cookies.clear();
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

it("retries a password update after recovery without consuming the same code twice", async () => {
  const token = "one-time-recovery-token";
  test.verifyOtp.mockResolvedValueOnce({ data: { user }, error: null });
  test.getUser.mockResolvedValue({ data: { user } });
  test.updateUser.mockResolvedValueOnce({ error: new Error("Temporary password service error") })
    .mockResolvedValueOnce({ error: null });

  await expect(acceptPartnerInvite(token, "recovery", "test-password-2026")).rejects.toThrow("Temporary");
  await expect(acceptPartnerInvite(token, "recovery", "test-password-2026")).resolves.toBe("member");
  expect(test.verifyOtp).toHaveBeenCalledTimes(1);
  expect(test.updateUser).toHaveBeenCalledTimes(2);
  expect(test.cookies.get("og_partner_password_retry")).toBe("");
});

it.each([
  { field: "email", value: "mail@localhost", error: "email đúng định dạng" },
  { field: "email", value: "mail@-domain.vn", error: "email đúng định dạng" },
  { field: "email", value: "mail..test@domain.vn", error: "email đúng định dạng" },
  { field: "email", value: "mail@domain.123", error: "email đúng định dạng" },
  { field: "phone", value: "091234567", error: "số điện thoại Việt Nam" },
  { field: "phone", value: "+1 202 555 0123", error: "số điện thoại Việt Nam" },
  { field: "phone", value: "+84 0912 345 678", error: "số điện thoại Việt Nam" },
  { field: "full_name", value: "1234", error: "họ và tên" },
])("does not send a signup code when $field is $value", async ({ field, value, error }) => {
  expect(await registerCommunityAction({}, form({ ...registration, [field]: value }))).toHaveProperty("error", expect.stringContaining(error));
  expect(test.rateLimit).not.toHaveBeenCalled();
  expect(test.signUp).not.toHaveBeenCalled();
});

it("sends and resends a signup code without creating an invitation", async () => {
  test.signUp.mockResolvedValue({ data: { user: { identities: [{ provider: "email" }] }, session: null }, error: null });
  test.resend.mockResolvedValue({ error: null });
  const result = await registerCommunityAction({}, form({ ...registration, email: email.toUpperCase() }));
  expect(result.verificationEmail).toBe(email);
  expect(test.signUp).toHaveBeenCalledWith({ email, password: expect.stringMatching(/^[a-f0-9]{48}aA1!$/),
    options: { data: { community_display_name: "Nguyễn A" } } });
  test.emailStatus.mockResolvedValue({ data: "pending", error: null });
  await registerCommunityAction(result, form({ email, intent: "resend" }));
  expect(test.resend).toHaveBeenCalledWith({ type: "signup", email });
});

it.each([
  { caseName: "an obfuscated duplicate", response: { data: { user: { identities: [] }, session: null }, error: null } },
  { caseName: "an explicit duplicate", response: { data: { user: null, session: null }, error: { code: "user_already_exists" } } },
])("keeps the signup form visible for $caseName", async ({ response }) => {
  test.signUp.mockResolvedValue(response);
  const result = await registerCommunityAction({}, form(registration));
  expect(result).toEqual({ error: expect.stringContaining("dùng email khác") });
  expect(test.resend).not.toHaveBeenCalled();
});

it("rejects a legacy eight-digit code before calling Auth", async () => {
  const otp = form({ ...registration, intent: "verify", otp: "12345678", password: "test-password-2026" });
  expect(await registerCommunityAction({}, otp)).toMatchObject({ verificationEmail: email, error: expect.stringContaining("6 chữ số") });
  expect(test.verifyOtp).not.toHaveBeenCalled();
});

it("checks the password confirmation before consuming a signup code", async () => {
  const otp = form({ ...registration, intent: "verify", otp: "012345",
    password: "test-password-2026", confirm_password: "different-password" });
  expect(await registerCommunityAction({}, otp)).toEqual({ verificationEmail: email, error: "Mật khẩu xác nhận chưa khớp." });
  expect(test.verifyOtp).not.toHaveBeenCalled();
});

it("saves name and phone on successful OTP verification and returns the member to the article", async () => {
  const otp = form({ ...registration, intent: "verify", otp: "012345",
    password: "test-password-2026", confirm_password: "test-password-2026", next });
  test.emailStatus.mockResolvedValue({ data: "pending", error: null });
  test.updateUser.mockResolvedValue({ error: null });
  test.verifyOtp.mockResolvedValueOnce({ data: {}, error: { code: "otp_expired" } })
    .mockResolvedValueOnce({ data: { user, session: {} }, error: null });
  expect(await registerCommunityAction({}, otp)).toMatchObject({ verificationEmail: email, error: expect.any(String) });
  expect(test.updateUser).not.toHaveBeenCalled();
  await expect(registerCommunityAction({}, otp)).rejects.toThrow(next);
  expect(test.verifyOtp).toHaveBeenCalledWith({ type: "signup", email, token: "012345" });
  expect(test.updateUser).toHaveBeenCalledWith({ password: "test-password-2026", data: {
    community_display_name: "Nguyễn A", community_full_name: "Nguyễn Văn A", community_contact_phone: "+84912345678",
  } });
});

it.each(["registered", "recoverable"])("blocks a new signup and resending for a %s email before calling Auth", async (status) => {
  test.emailStatus.mockResolvedValue({ data: status, error: null });
  expect(await registerCommunityAction({}, form(registration))).toHaveProperty("error");
  expect(await registerCommunityAction({}, form({ email, intent: "resend" }))).toHaveProperty("error");
  expect(test.signUp).not.toHaveBeenCalled();
  expect(test.resend).not.toHaveBeenCalled();
});

it("sends a fresh code for a pending registration without signing up again", async () => {
  test.emailStatus.mockResolvedValue({ data: "pending", error: null });
  test.resend.mockResolvedValue({ error: null });
  const result = await registerCommunityAction({}, form({ ...registration, phone: "+84 912 345 678" }));
  expect(result).toMatchObject({ verificationEmail: email, message: expect.stringContaining("vừa gửi") });
  expect(test.signUp).not.toHaveBeenCalled();
  expect(test.resend).toHaveBeenCalledWith({ type: "signup", email });
});

it("keeps the verification form and reports a cooldown when a pending registration cannot resend yet", async () => {
  test.emailStatus.mockResolvedValue({ data: "pending", error: null });
  test.resend.mockResolvedValue({ error: { code: "over_email_send_rate_limit" } });
  const result = await registerCommunityAction({}, form(registration));
  expect(result).toEqual({ verificationEmail: email, error: expect.stringContaining("Vui lòng chờ") });
  expect(test.signUp).not.toHaveBeenCalled();
});

it.each(["new", "pending", "registered"])("does not email a password reset for a %s email", async (status) => {
  test.emailStatus.mockResolvedValue({ data: status, error: null });
  expect(await requestPartnerResetAction({}, form({ email }))).toHaveProperty("message");
  expect(test.resetPassword).not.toHaveBeenCalled();
});

it("emails password recovery for an existing community account even when signup is disabled", async () => {
  vi.stubEnv("OG_COMMUNITY_OTP_ENABLED", "0");
  test.emailStatus.mockResolvedValue({ data: "recoverable", error: null });
  test.resetPassword.mockResolvedValue({ error: null });
  expect(await requestPartnerResetAction({}, form({ email: email.toUpperCase() }))).toHaveProperty("message");
  expect(test.resetPassword).toHaveBeenCalledWith(email, { redirectTo: "https://organic.example.test/cong-dong/dat-mat-khau" });
});

it("marks an expired recovery link for replacement", async () => {
  test.verifyOtp.mockResolvedValue({ data: {}, error: { code: "otp_expired" } });
  const recovery = form({ token: "one-time-recovery-token", type: "recovery",
    password: "test-password-2026", confirm_password: "test-password-2026" });
  expect(await acceptInviteAction({}, recovery)).toMatchObject({ linkInvalid: true, error: expect.stringContaining("hết hạn") });
  expect(test.updateUser).not.toHaveBeenCalled();
});

it("delivers approved sign-in to the requested article and keeps members separate from partners", async () => {
  test.signInWithPassword.mockResolvedValue({ data: { user }, error: null });
  const input = { email, password: "test-password-2026" };
  await expect(partnerLoginAction({}, form({ ...input, next }))).rejects.toThrow(next);
  await expect(partnerLoginAction({}, form({ ...input, next: "//example.test" }))).rejects.toThrow(/^\/cong-dong$/);
  await expect(partnerLoginAction({}, form({ ...input, next: "/cong-dong/quen-mat-khau" }))).rejects.toThrow(/^\/cong-dong$/);
  test.user.mockResolvedValue(user);
  expect(await partnerSession()).toBeNull();
});

it("reports a sign-in cooldown when Auth rate limits a login attempt", async () => {
  test.signInWithPassword.mockResolvedValue({ error: { status: 429, code: "over_request_rate_limit" } });
  expect(await partnerLoginAction({}, form({ email, password: "test-password-2026" })))
    .toHaveProperty("error", expect.stringContaining("thử lại sau"));
});

it("blocks guests, unverified accounts and disabled partners from commenting", async () => {
  const input = form({ id: post, name: "Tên giả", body: "Bình luận thử" });
  expect(await commentAction({}, input)).toHaveProperty("error", "Bạn cần đăng nhập để bình luận.");
  test.user.mockResolvedValue({ ...user, email_confirmed_at: null });
  expect(await commentAction({}, input)).toHaveProperty("error", "Bạn cần đăng nhập để bình luận.");
  test.user.mockResolvedValue(user);
  test.partner.mockResolvedValue({ data: { status: "disabled" }, error: null });
  expect(await commentAction({}, input)).toHaveProperty("error", "Bạn cần đăng nhập để bình luận.");
  expect(test.addComment).not.toHaveBeenCalled();
});

it("uses the verified account identity and keeps comment moderation", async () => {
  test.user.mockResolvedValue(user);
  test.addComment.mockResolvedValue("pending-comment");
  expect(await commentAction({}, form({ id: post, name: "Tên giả", body: "Bình luận thử" }))).toHaveProperty("message");
  expect(test.addComment).toHaveBeenCalledWith(post, user.id, "Nguyễn A", "Bình luận thử");
  expect(test.review).toHaveBeenCalledWith({ kind: "comment", id: "pending-comment", revision: 0 });
});

it("blocks forbidden phrases before storing a comment or requesting AI review", async () => {
  test.user.mockResolvedValue(user);
  await expect(commentAction({}, form({ id: post, body: "ĐỊT... MẸ" }))).resolves.toHaveProperty("error", expect.stringContaining("từ ngữ"));
  expect(test.addComment).not.toHaveBeenCalled();
  expect(test.review).not.toHaveBeenCalled();
});

it("accepts consecutive comments and queues them separately", async () => {
  test.user.mockResolvedValue(user);
  test.addComment.mockResolvedValueOnce("first-comment").mockResolvedValueOnce("second-comment");
  await expect(commentAction({}, form({ id: post, body: "Sản phẩm dùng cho gà con được không?" }))).resolves.toHaveProperty("message");
  await expect(commentAction({}, form({ id: post, body: "Cảm ơn đội tư vấn." }))).resolves.toHaveProperty("message");
  expect(test.review).toHaveBeenNthCalledWith(1, { kind: "comment", id: "first-comment", revision: 0 });
  expect(test.review).toHaveBeenNthCalledWith(2, { kind: "comment", id: "second-comment", revision: 0 });
});
