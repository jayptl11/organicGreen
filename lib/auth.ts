import { createHmac, timingSafeEqual } from "node:crypto";
import * as nextHeaders from "next/headers";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { authSiteOrigin, localDemo } from "./config";
import { authenticatedDatabase, authenticatedUser } from "./supabase";

const demoCookie = "og_demo_session";
const demoEmail = "quantri@example.test";

function sign(expiration: string) {
  return createHmac("sha256", process.env.OG_DEMO_SESSION_SECRET!).update(expiration).digest("base64url");
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function safeAdminNext(raw?: string | null) {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/quan-tri") || trimmed.startsWith("//") ||
    trimmed.startsWith("/quan-tri/dang-nhap") || trimmed.startsWith("/quan-tri/dat-mat-khau") ||
    trimmed.length > 300 || /[\r\n\\]/.test(trimmed)) return "";
  return trimmed;
}

export const adminSession = cache(async function adminSession() {
  if (localDemo()) {
    const [expires, signature] = ((await cookies()).get(demoCookie)?.value || "").split(".");
    return Number(expires) > Date.now() && signature && same(signature, sign(expires))
      ? { demo: true as const, email: demoEmail, userId: "00000000-0000-4000-8000-000000000100" } : null;
  }
  const db = await authenticatedDatabase();
  if (!db) return null;
  const user = await authenticatedUser();
  if (!user) return null;
  const role = await db.rpc("is_og_admin");
  return !role.error && role.data === true ? { demo: false as const, db, email: user.email || "", userId: user.id } : null;
});

export async function requireAdmin() {
  const session = await adminSession();
  if (session) return session;
  const jar = await cookies();
  const hadSessionCookie = localDemo()
    ? Boolean(jar.get(demoCookie)?.value)
    : jar.getAll().some(({ name }) => /^sb-[\w.-]+-auth-token(?:\.\d+)?$/.test(name));
  let next = "";
  try {
    const reqHeaders = typeof nextHeaders.headers === "function" ? await nextHeaders.headers() : null;
    next = safeAdminNext(reqHeaders?.get("x-og-admin-next"));
  } catch {}
  const params = new URLSearchParams();
  if (hadSessionCookie && (localDemo() || !await authenticatedUser().catch(() => null))) params.set("het-phien", "1");
  if (next && next !== "/quan-tri") params.set("next", next);
  const suffix = params.toString();
  redirect(suffix ? `/quan-tri/dang-nhap?${suffix}` : "/quan-tri/dang-nhap");
}

export async function signInAdmin(email: string, password: string) {
  if (localDemo()) {
    if (email !== demoEmail || !same(password, process.env.OG_DEMO_PASSWORD || "")) return false;
    const expires = String(Date.now() + 8 * 60 * 60 * 1000);
    (await cookies()).set(demoCookie, expires + "." + sign(expires), {
      httpOnly: true, sameSite: "lax", path: "/", maxAge: 8 * 60 * 60,
    });
    return true;
  }
  const db = await authenticatedDatabase();
  if (!db) return false;
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) return false;
  const role = await db.rpc("is_og_admin");
  if (!role.error && role.data === true) return true;
  await db.auth.signOut({ scope: "local" });
  return false;
}

export async function signOutAdmin() {
  if (localDemo()) (await cookies()).delete(demoCookie);
  else await (await authenticatedDatabase())?.auth.signOut({ scope: "local" });
}

export async function requestAdminPasswordReset(email: string) {
  if (localDemo()) return { demo: true as const };
  const db = await authenticatedDatabase();
  const origin = authSiteOrigin();
  if (!db || !origin) throw new Error("RESET_UNAVAILABLE");
  const redirectTo = new URL("/quan-tri/dat-mat-khau", origin).href;
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw error;
  return { demo: false as const };
}

export async function completeAdminPasswordReset(token: string, password: string) {
  if (localDemo()) return false;
  const db = await authenticatedDatabase();
  if (!db) return false;
  const { data, error } = await db.auth.verifyOtp({ token_hash: token, type: "recovery" });
  if (error || !data.user) return false;
  const role = await db.rpc("is_og_admin");
  if (role.error || role.data !== true) {
    await db.auth.signOut({ scope: "local" });
    return false;
  }
  const updated = await db.auth.updateUser({ password });
  if (updated.error) {
    await db.auth.signOut({ scope: "local" });
    throw updated.error;
  }
  return true;
}

export async function changeAdminPassword(currentPassword: string, newPassword: string) {
  const session = await requireAdmin();
  if (session.demo) throw new Error("DEMO_ACCOUNT");
  const check = await session.db.auth.signInWithPassword({ email: session.email, password: currentPassword });
  if (check.error) return false;
  const updated = await session.db.auth.updateUser({ password: newPassword });
  if (updated.error) throw updated.error;
  return true;
}
