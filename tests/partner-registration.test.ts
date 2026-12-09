import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { acceptInviteAction, reviewPartnerApplicationAction, submitPartnerApplicationAction } from "@/app/community-actions";
import { signInAdmin } from "@/lib/auth";
import { partnerSession, signInPartner } from "@/lib/community-auth";
import { localPartnerProfile, localPartners } from "@/lib/community-local";
import { partnerApplicationsForAdmin } from "@/lib/partner-applications";

const jar = vi.hoisted(() => new Map<string, { value: string }>());

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (key: string) => jar.get(key), set: (key: string, value: string) => jar.set(key, { value }) }),
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), unstable_cache: (callback: unknown) => callback,
}));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url); } }));
vi.mock("node:sqlite", async (original) => {
  const sqlite = await original<typeof import("node:sqlite")>();
  return { ...sqlite, DatabaseSync: class extends sqlite.DatabaseSync { constructor() { super(":memory:"); } } };
});

const password = "local-fixture-2026";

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

it("stores one private application and grants access only after approval and activation", async () => {
  const email = "farm-registration@example.test";
  const values = { name: "Nguyễn A", email: email.toUpperCase(), phone: "0900 000 000", farm_name: "Trại A" };
  expect(await submitPartnerApplicationAction({}, form({ ...values, phone: "123" }))).toHaveProperty("error");
  expect(await submitPartnerApplicationAction({}, form(values))).toHaveProperty("message");
  expect(await submitPartnerApplicationAction({}, form({ ...values, email, name: "Đơn trùng" }))).toHaveProperty("message");
  expect(await signInPartner(email, password)).toBe(false);
  await expect(partnerApplicationsForAdmin()).rejects.toThrow("/quan-tri/dang-nhap");

  expect(await signInAdmin("quantri@example.test", password)).toBe(true);
  const applications = (await partnerApplicationsForAdmin())?.filter((entry) => entry.email === email);
  expect(applications).toHaveLength(1);
  const [application] = applications!;
  expect(application).toMatchObject({ status: "pending", display_name: "Nguyễn A", phone: "0900000000" });

  const approval = form({ id: application.id, decision: "approved" });
  const result = await reviewPartnerApplicationAction({}, approval);
  expect(result.inviteLink).toBeTruthy();
  expect(await reviewPartnerApplicationAction({}, approval)).toHaveProperty("error");
  expect(await signInPartner(email, password)).toBe(false);

  const invite = new URL(result.inviteLink!, "https://example.test");
  const token = new URLSearchParams(invite.hash.slice(1)).get("token_hash")!;
  const activation = form({ token, type: "invite", password, confirm_password: password });
  await expect(acceptInviteAction({}, activation)).rejects.toThrow("/cong-dong/bai-cua-toi");
  const partner = await partnerSession();
  expect(partner).toMatchObject({ status: "active", email });
  expect(localPartnerProfile(partner!.user_id)?.farm_name).toBe("Trại A");
  expect(await acceptInviteAction({}, activation)).toHaveProperty("error");
});

it("declines a request without provisioning a partner account", async () => {
  const email = "declined-registration@example.test";
  await submitPartnerApplicationAction({}, form({ name: "Nguyễn B", email, phone: "0900000001" }));
  await signInAdmin("quantri@example.test", password);
  const request = (await partnerApplicationsForAdmin())?.find((entry) => entry.email === email);
  expect(request).toBeDefined();
  const result = await reviewPartnerApplicationAction({}, form({ id: request!.id, decision: "declined" }));
  expect(result).toEqual({ message: "Đã từ chối đăng ký." });
  expect(localPartners().some((partner) => partner.email === email)).toBe(false);
});
