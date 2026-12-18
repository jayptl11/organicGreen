import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { commentAction, partnerLoginAction, registerCommunityAction } from "@/app/community-actions";
import { acceptPartnerInvite, partnerSession } from "@/lib/community-auth";

const test = vi.hoisted(() => ({
  user: vi.fn(), signUp: vi.fn(), resend: vi.fn(), verifyOtp: vi.fn(),
  signInWithPassword: vi.fn(), signOut: vi.fn(), partner: vi.fn(), updateUser: vi.fn(), getUser: vi.fn(),
  cookies: new Map<string, string>(),
  addComment: vi.fn(), review: vi.fn(), rateLimit: vi.fn(),
}));

vi.mock("@/lib/config", () => ({
  localDemo: () => false, supabaseConnection: () => ({ url: "https://db.example.test", key: "test-public-key" }),
}));
vi.mock("@/lib/supabase", () => ({
  authenticatedUser: test.user,
  authenticatedDatabase: async () => ({
    auth: { signUp: test.signUp, resend: test.resend, verifyOtp: test.verifyOtp, signInWithPassword: test.signInWithPassword,
      signOut: test.signOut, updateUser: test.updateUser, getUser: test.getUser },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: test.partner }) }) }),
  }),
  serviceDatabase: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: test.partner }) }) }) }),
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

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.stubEnv("OG_COMMUNITY_OTP_ENABLED", "1");
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-private-key");
  test.user.mockResolvedValue(null);
  test.partner.mockResolvedValue({ data: null, error: null });
  test.rateLimit.mockResolvedValue(true);
});

it("keeps public registration unavailable until email delivery is configured", async () => {
  vi.stubEnv("OG_COMMUNITY_OTP_ENABLED", "0");
  expect(await registerCommunityAction({}, form({ email, name: "Nguyễn A", password: "test-password-2026" }))).toHaveProperty("error");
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

it("sends and resends a signup code without creating an invitation", async () => {
  test.signUp.mockResolvedValue({ data: { session: null }, error: null });
  test.resend.mockResolvedValue({ error: null });
  const result = await registerCommunityAction({}, form({ email: email.toUpperCase(), name: "Nguyễn A", password: "test-password-2026" }));
  expect(result.verificationEmail).toBe(email);
  expect(test.signUp).toHaveBeenCalledWith({ email, password: "test-password-2026", options: { data: { community_display_name: "Nguyễn A" } } });
  await registerCommunityAction(result, form({ email, intent: "resend" }));
  expect(test.resend).toHaveBeenCalledWith({ type: "signup", email });
});

it("rejects invalid OTP and returns a verified member to the article", async () => {
  const otp = form({ email, intent: "verify", otp: "012345", next });
  test.verifyOtp.mockResolvedValueOnce({ data: {}, error: { code: "otp_expired" } })
    .mockResolvedValueOnce({ data: { user, session: {} }, error: null });
  expect(await registerCommunityAction({}, otp)).toMatchObject({ verificationEmail: email, error: expect.any(String) });
  await expect(registerCommunityAction({}, otp)).rejects.toThrow(next);
  expect(test.verifyOtp).toHaveBeenCalledWith({ type: "email", email, token: "012345" });
});

it("delivers approved sign-in to the requested article and keeps members separate from partners", async () => {
  test.signInWithPassword.mockResolvedValue({ data: { user }, error: null });
  const input = { email, password: "test-password-2026" };
  await expect(partnerLoginAction({}, form({ ...input, next }))).rejects.toThrow(next);
  await expect(partnerLoginAction({}, form({ ...input, next: "//example.test" }))).rejects.toThrow(/^\/cong-dong$/);
  test.user.mockResolvedValue(user);
  expect(await partnerSession()).toBeNull();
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
