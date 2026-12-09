import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { localDemo } from "./config";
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
  if (!session) redirect("/quan-tri/dang-nhap");
  return session;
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
  await db.auth.signOut();
  return false;
}

export async function signOutAdmin() {
  if (localDemo()) (await cookies()).delete(demoCookie);
  else await (await authenticatedDatabase())?.auth.signOut();
}
