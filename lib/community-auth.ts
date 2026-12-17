import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { requireAdmin } from "./auth";
import { localDemo, supabaseConnection } from "./config";
import { localAcceptInvite, localInvite, localPartner, localPartnerLogin, localPartners, localSetPartner } from "./community-local";
import { authenticatedDatabase, authenticatedUser, serviceDatabase } from "./supabase";
import type { Partner } from "./community";

const cookieName = "og_demo_partner";
const fields = "user_id,email,display_name,status";

export function communityRegistrationAvailable() {
  return !localDemo() && process.env.OG_COMMUNITY_OTP_ENABLED === "1" &&
    Boolean(supabaseConnection() && process.env.SUPABASE_SECRET_KEY);
}

async function readCommunityPartner(id: string) {
  const db = await authenticatedDatabase();
  if (!db) return null;
  const { data, error } = await db.from("community_partners").select(fields).eq("user_id", id).maybeSingle();
  if (error) throw error;
  return data as Partner | null;
}

const signedInCommunityPartner = cache(readCommunityPartner);

function signature(value: string) {
  return createHmac("sha256", process.env.OG_DEMO_SESSION_SECRET!).update("partner:" + value).digest("base64url");
}

async function setLocalPartnerCookie(id: string) {
  const value = id + "." + (Date.now() + 8 * 60 * 60 * 1000);
  (await cookies()).set(cookieName, value + "." + signature(value), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 8 * 60 * 60,
  });
}

export const partnerSession = cache(async function partnerSession(): Promise<Partner | null> {
  if (localDemo()) {
    const [id, expires, signed] = ((await cookies()).get(cookieName)?.value || "").split(".");
    if (!signed || !(Number(expires) > Date.now())) return null;
    const expected = Buffer.from(signature(id + "." + expires));
    const given = Buffer.from(signed);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    const row = localPartner(id);
    return row?.status === "active" ? row : null;
  }
  const user = await authenticatedUser();
  if (!user) return null;
  const partner = await signedInCommunityPartner(user.id);
  return partner?.status === "active" ? partner : null;
});

export const communityMemberSession = cache(async function communityMemberSession() {
  if (localDemo()) {
    const partner = await partnerSession();
    return partner ? { id: partner.user_id, displayName: partner.display_name, partner: true } : null;
  }
  const user = await authenticatedUser();
  if (!user?.email_confirmed_at) return null;
  const partner = await signedInCommunityPartner(user.id);
  if (partner && partner.status !== "active") return null;
  const name = user.user_metadata?.community_display_name;
  return { id: user.id, displayName: partner?.display_name || (typeof name === "string" && name.trim().slice(0, 60)) || "Thành viên",
    partner: Boolean(partner) };
});

export async function requirePartner() {
  const partner = await partnerSession();
  if (!partner) redirect("/cong-dong/dang-nhap");
  return partner;
}

export async function signInPartner(email: string, password: string) {
  if (localDemo()) {
    const id = localPartnerLogin(email, password);
    if (!id) return false;
    await setLocalPartnerCookie(id);
    return "partner" as const;
  }
  const db = await authenticatedDatabase();
  if (!db) return false;
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error || !data.user) return false;
  if (data.user.email_confirmed_at) {
    const role = await readCommunityPartner(data.user.id);
    if (!role) return "member" as const;
    if (role.status === "active") return "partner" as const;
  }
  await db.auth.signOut({ scope: "local" });
  return false;
}

export async function sendCommunityRegistrationCode(email: string, details?: { name: string; password: string }) {
  const db = await authenticatedDatabase();
  if (!db) throw new Error("COMMUNITY_REGISTRATION_UNAVAILABLE");
  if (!details) {
    const { error } = await db.auth.resend({ type: "signup", email });
    if (error) throw error;
    return;
  }
  const { data, error } = await db.auth.signUp({ email, password: details.password,
    options: { data: { community_display_name: details.name } } });
  if (error) throw error;
  if (data.session) {
    await db.auth.signOut({ scope: "local" });
    throw new Error("COMMUNITY_EMAIL_CONFIRMATION_REQUIRED");
  }
}

export async function verifyCommunityRegistrationCode(email: string, token: string) {
  const db = await authenticatedDatabase();
  if (!db) return false;
  const { data, error } = await db.auth.verifyOtp({ type: "email", email, token });
  if (error || !data.user?.email_confirmed_at || !data.session) return false;
  const partner = await readCommunityPartner(data.user.id);
  if (!partner || partner.status === "active") return true;
  await db.auth.signOut({ scope: "local" });
  return false;
}

export async function signOutPartner() {
  if (localDemo()) (await cookies()).delete(cookieName);
  else await (await authenticatedDatabase())?.auth.signOut({ scope: "local" });
}

export async function partnersForAdmin(ids?: string[]) {
  const session = await requireAdmin();
  if (ids && !ids.length) return [];
  if (session.demo) return localPartners().filter(partner => !ids || ids.includes(partner.user_id));
  let lookup = session.db.from("community_partners").select(fields).order("display_name");
  if (ids) lookup = lookup.in("user_id", ids);
  const { data, error } = await lookup;
  if (error) throw error;
  return data as Partner[];
}

function inviteRedirect() {
  const origin = process.env.OG_SITE_URL;
  if (!origin) throw new Error("INVITE_ORIGIN");
  const redirectTo = new URL("/cong-dong/dat-mat-khau", origin);
  if (redirectTo.protocol !== "https:") throw new Error("INVITE_ORIGIN");
  return redirectTo.href;
}

export async function invitePartner(email: string, displayName: string, { resendId, farmName = "" }: { resendId?: string; farmName?: string } = {}) {
  const session = await requireAdmin();
  if (session.demo) {
    const existing = resendId ? localPartner(resendId) : null;
    if (resendId && existing?.status !== "invited") throw new Error("PARTNER_CHANGED");
    const token = localInvite(existing?.email || email, existing?.display_name || displayName, farmName, Boolean(resendId));
    return "/cong-dong/dat-mat-khau#token_hash=" + token + "&type=invite";
  }
  const db = serviceDatabase();
  const query = db.from("community_partners").select(fields);
  const { data: existing, error: lookupError } = await (resendId ? query.eq("user_id", resendId) : query.eq("email", email)).maybeSingle();
  if (lookupError) throw lookupError;
  if (resendId && existing?.status !== "invited") throw new Error("PARTNER_CHANGED");
  if (!resendId && existing) throw new Error("PARTNER_EXISTS");
  const target = existing?.email || email;
  const redirectTo = inviteRedirect();
  if (existing) {
    const { data, error: identityError } = await db.auth.admin.getUserById(existing.user_id);
    if (identityError || data.user?.email?.toLowerCase() !== target) throw new Error("PARTNER_CHANGED");
    const { error } = data.user.email_confirmed_at
      ? await db.auth.resetPasswordForEmail(target, { redirectTo })
      : await db.auth.admin.inviteUserByEmail(target, { redirectTo });
    if (error) throw error;
    return;
  }
  // Provision access before addressing the email. A mail failure can then be
  // retried from the existing pending membership without granting a second role.
  const { data, error } = await db.auth.admin.createUser({ email: target, email_confirm: false });
  if (error || !data.user) throw error || new Error("INVITE_FAILED");
  const saved = await db.from("community_partners").insert({
    user_id: data.user.id, email: target, display_name: displayName, farm_name: farmName, status: "invited",
  });
  if (saved.error) {
    if (["23503", "23505", "23514"].includes(saved.error.code)) {
      await db.auth.admin.deleteUser(data.user.id).catch(() => {});
    }
    throw saved.error;
  }
  const invitation = await db.auth.admin.inviteUserByEmail(target, { redirectTo });
  if (invitation.error) throw new Error("INVITE_PENDING");
}

export async function acceptPartnerInvite(token: string, type: "invite" | "recovery", password: string) {
  if (localDemo()) {
    const id = localAcceptInvite(token, password);
    if (!id) return false;
    await setLocalPartnerCookie(id);
    return true;
  }
  const db = await authenticatedDatabase();
  if (!db) return false;
  const { data, error } = await db.auth.verifyOtp({ token_hash: token, type });
  const user = data.user;
  if (error || !user) return false;
  const service = serviceDatabase();
  const { data: row, error: roleError } = await service.from("community_partners").select("status")
    .eq("user_id", user.id).eq("status", "invited").maybeSingle();
  if (roleError || !row) {
    await db.auth.signOut({ scope: "local" });
    return false;
  }
  const updated = await db.auth.updateUser({ password });
  if (updated.error) {
    await db.auth.signOut({ scope: "local" });
    throw updated.error;
  }
  const activated = await service.from("community_partners").update({ status: "active" })
    .eq("user_id", user.id).eq("status", "invited").select("user_id").maybeSingle();
  if (!activated.data || activated.error) {
    await db.auth.signOut({ scope: "local" });
    throw activated.error || new Error("PARTNER_CHANGED");
  }
  return true;
}

export async function setPartnerAccess(id: string, active: boolean) {
  const admin = await requireAdmin();
  if (admin.demo) return localSetPartner(id, active);
  const { data, error } = await serviceDatabase().from("community_partners")
    .update({ status: active ? "active" : "disabled" })
    .eq("user_id", id).eq("status", active ? "disabled" : "active").select("user_id").maybeSingle();
  if (error || !data) throw error || new Error("PARTNER_CHANGED");
}
