import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import * as nextHeaders from "next/headers";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { adminSession, requireAdmin, signOutAdmin } from "./auth";
import { authSiteOrigin, localDemo, supabaseConnection } from "./config";
import {
  localAcceptInvite, localChangePartnerPassword, localInvite, localPartner, localPartnerLogin, localPartnerProfile,
  localPartnerResetToken, localPartners, localSetPartner,
} from "./community-local";
import { authenticatedDatabase, authenticatedUser, serviceDatabase } from "./supabase";
import { safePartnerNext, type Partner } from "./community";
import type { CommunityRegistrationDetails } from "./community-registration";

type CommunityMember = {
  id: string; displayName: string; partner: boolean; avatar: string | null; fullName: string; phone: string; admin?: true;
};

const cookieName = "og_demo_partner";
const fields = "user_id,email,display_name,status";
const recoveryCookie = "og_partner_password_retry";
const recoveryLifetime = 600;

export function communityRegistrationAvailable() {
  return !localDemo() && process.env.OG_COMMUNITY_OTP_ENABLED === "1" &&
    Boolean(supabaseConnection() && process.env.SUPABASE_SECRET_KEY);
}

async function readCommunityPartner(id: string) {
  const db = await authenticatedDatabase();
  if (!db) return null;
  const { data, error } = await db.from("community_partners").select("user_id,email,display_name,status,avatar_file").eq("user_id", id).maybeSingle();
  if (error) throw error;
  return data as Partner | null;
}

const signedInCommunityPartner = cache(readCommunityPartner);

function communityDisplayName(metadata: Record<string, unknown> | undefined) {
  const name = metadata?.community_display_name;
  return typeof name === "string" ? name.trim().slice(0, 60) : "";
}

function passwordRetrySignature(userId: string, token: string, type: string, expires: string) {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("AUTH_UNAVAILABLE");
  return createHmac("sha256", secret).update(JSON.stringify(["community-password", userId, token, type, expires])).digest();
}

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
  if (!user?.email_confirmed_at) return null;
  const partner = await signedInCommunityPartner(user.id);
  return partner?.status === "active" ? partner : null;
});

export const communityMemberSession = cache(async function communityMemberSession(): Promise<CommunityMember | null> {
  const admin = await adminSession().catch(() => null);
  if (admin) return { id: admin.userId, displayName: "Organic Green", partner: false,
    avatar: null, fullName: "Organic Green", phone: "", admin: true };
  if (localDemo()) {
    const partner = await partnerSession();
    return partner ? { id: partner.user_id, displayName: partner.display_name, partner: true,
      avatar: localPartnerProfile(partner.user_id)?.avatar_file ?? null, fullName: partner.display_name, phone: "" } : null;
  }
  const user = await authenticatedUser();
  if (!user?.email_confirmed_at) return null;
  const partner = await signedInCommunityPartner(user.id);
  if (partner?.status === "invited") return null;
  const name = partner?.display_name || communityDisplayName(user.user_metadata);
  return name ? { id: user.id, displayName: name, partner: partner?.status === "active",
    avatar: partner && "avatar_file" in partner && typeof partner.avatar_file === "string" ? partner.avatar_file : null,
    fullName: typeof user.user_metadata?.community_full_name === "string" ? user.user_metadata.community_full_name : name,
    phone: typeof user.user_metadata?.community_contact_phone === "string" ? user.user_metadata.community_contact_phone : "" } : null;
});

export async function communityProfileSession() {
  if (localDemo()) return partnerSession();
  const member = await communityMemberSession();
  if (!member) return null;
  return signedInCommunityPartner(member.id);
}

export async function requireCommunityProfile() {
  const profile = await communityProfileSession();
  if (profile) return profile;
  if (await communityMemberSession()) redirect("/cong-dong?ho-so=chua-san-sang");
  return redirectCommunityLogin();
}

export async function requirePartner() {
  const partner = await partnerSession();
  if (partner) return partner;
  if (await communityMemberSession()) redirect("/cong-dong?quyen-dang=tam-dung");
  return redirectCommunityLogin();
}

async function redirectCommunityLogin(): Promise<never> {
  const jar = await cookies();
  const hadSessionCookie = localDemo()
    ? Boolean(jar.get(cookieName)?.value)
    : jar.getAll().some(({ name }) => /^sb-[\w.-]+-auth-token(?:\.\d+)?$/.test(name));
  let next = "";
  try {
    const reqHeaders = typeof nextHeaders.headers === "function" ? await nextHeaders.headers() : null;
    next = safePartnerNext(reqHeaders?.get("x-og-partner-next") || "");
  } catch {}
  const params = new URLSearchParams();
  if (hadSessionCookie) params.set("het-phien", "1");
  if (next) params.set("next", next);
  const suffix = params.toString();
  redirect(suffix ? `/cong-dong/dang-nhap?${suffix}` : "/cong-dong/dang-nhap");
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
  if (error && (error.status === 429 || (error.status ?? 0) >= 500)) throw error;
  if (error || !data.user) return false;
  if (data.user.email_confirmed_at) {
    const role = await readCommunityPartner(data.user.id);
    if (!role && communityDisplayName(data.user.user_metadata)) return "member" as const;
    if (role?.status === "active") return "partner" as const;
    if (role?.status === "disabled" && communityDisplayName(data.user.user_metadata)) return "member" as const;
  }
  await db.auth.signOut({ scope: "local" });
  return false;
}

export async function signOutPartner() {
  if (localDemo()) {
    (await cookies()).delete(cookieName);
    await signOutAdmin();
  } else await (await authenticatedDatabase())?.auth.signOut({ scope: "local" });
}

export async function communityEmailStatus(email: string) {
  const { data, error } = await serviceDatabase().rpc("og_community_email_status", { p_email: email });
  if (error) throw error;
  if (data === "new" || data === "pending" || data === "recoverable" || data === "registered") return data;
  throw new Error("COMMUNITY_REGISTRATION_UNAVAILABLE");
}

export async function sendCommunityRegistrationCode(email: string, name?: string) {
  const db = await authenticatedDatabase();
  if (!db) throw new Error("COMMUNITY_REGISTRATION_UNAVAILABLE");
  if (!name) {
    const { error } = await db.auth.resend({ type: "signup", email });
    if (error) throw error;
    return true;
  }
  // An unverified registration has no password known to the person who submitted it.
  const { data, error } = await db.auth.signUp({ email, password: randomBytes(24).toString("hex") + "aA1!",
    options: { data: { community_display_name: name } } });
  if (error) throw error;
  if (data.session) {
    await db.auth.signOut({ scope: "local" });
    throw new Error("COMMUNITY_EMAIL_CONFIRMATION_REQUIRED");
  }
  // Supabase can return an obfuscated user with no identities for an existing confirmed email.
  return Boolean(data.user && data.user.identities?.length !== 0);
}

export async function verifyCommunityRegistrationCode(email: string, token: string, password: string, details: CommunityRegistrationDetails) {
  const db = await authenticatedDatabase();
  if (!db) return false;
  const { data, error } = await db.auth.verifyOtp({ type: "signup", email, token });
  if (error && (error.status === 429 || (error.status ?? 0) >= 500)) throw error;
  if (error || !data.user?.email_confirmed_at || !data.session) return false;
  let partner: Partner | null;
  try {
    partner = await readCommunityPartner(data.user.id);
  } catch {
    await db.auth.signOut({ scope: "local" });
    throw new Error("COMMUNITY_SIGNUP_PASSWORD_FAILED");
  }
  if (partner || !communityDisplayName(data.user.user_metadata)) {
    await db.auth.signOut({ scope: "local" });
    return false;
  }
  const { error: passwordError } = await db.auth.updateUser({ password, data: {
    community_display_name: details.name,
    community_full_name: details.fullName,
    community_contact_phone: details.phone,
  } });
  if (passwordError) {
    await db.auth.signOut({ scope: "local" });
    throw new Error("COMMUNITY_SIGNUP_PASSWORD_FAILED");
  }
  return true;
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
  const origin = process.env.OG_SITE_URL || authSiteOrigin();
  if (!origin) throw new Error("INVITE_ORIGIN");
  const redirectTo = new URL("/cong-dong/dat-mat-khau", origin);
  if (redirectTo.protocol !== "https:") throw new Error("INVITE_ORIGIN");
  return redirectTo.href;
}

export async function requestPartnerPasswordReset(email: string) {
  if (localDemo()) {
    const token = localPartnerResetToken({ email });
    return { demo: true as const, resetLink: token ? `/cong-dong/dat-mat-khau#token_hash=${token}&type=recovery` : undefined };
  }
  if (await communityEmailStatus(email) !== "recoverable") return { demo: false as const };
  const redirectTo = inviteRedirect();
  const db = await authenticatedDatabase();
  if (!db) throw new Error("RESET_UNAVAILABLE");
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw error;
  return { demo: false as const };
}

export async function sendPartnerPasswordResetByAdmin(id: string) {
  const session = await requireAdmin();
  if (session.demo) {
    const token = localPartnerResetToken({ id });
    if (!token) throw new Error("PARTNER_CHANGED");
    return `/cong-dong/dat-mat-khau#token_hash=${token}&type=recovery`;
  }
  const db = serviceDatabase();
  const { data: partner, error: lookupError } = await db.from("community_partners")
    .select("user_id,email,status").eq("user_id", id).eq("status", "active").maybeSingle();
  if (lookupError) throw lookupError;
  if (!partner) throw new Error("PARTNER_CHANGED");
  const redirectTo = inviteRedirect();
  const { error } = await db.auth.resetPasswordForEmail(partner.email, { redirectTo });
  if (error) throw error;
}

export async function changePartnerPassword(currentPassword: string, newPassword: string) {
  const partner = await requireCommunityProfile();
  if (localDemo()) return localChangePartnerPassword(partner.user_id, currentPassword, newPassword);
  const db = await authenticatedDatabase();
  if (!db) throw new Error("AUTH_UNAVAILABLE");
  const check = await db.auth.signInWithPassword({ email: partner.email, password: currentPassword });
  if (check.error) return false;
  const updated = await db.auth.updateUser({ password: newPassword });
  if (updated.error) throw updated.error;
  return true;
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
    const id = localAcceptInvite(token, password, type);
    if (!id) return false;
    await setLocalPartnerCookie(id);
    return true;
  }
  const db = await authenticatedDatabase();
  if (!db) return false;
  const jar = await cookies();
  const recoveryOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const,
    path: "/cong-dong/dat-mat-khau", maxAge: recoveryLifetime };
  const [expires = "", proof = ""] = (jar.get(recoveryCookie)?.value || "").split(".");
  let user;
  if (Number(expires) > Date.now() && /^[a-f0-9]{64}$/.test(proof)) {
    const { data } = await db.auth.getUser();
    if (data.user && timingSafeEqual(Buffer.from(proof, "hex"), passwordRetrySignature(data.user.id, token, type, expires))) {
      user = data.user;
    }
  }
  const retrying = Boolean(user);
  if (!user) {
    const { data, error } = await db.auth.verifyOtp({ token_hash: token, type });
    if (error && (error.status === 429 || (error.status ?? 0) >= 500)) throw error;
    if (error || !data.user) return false;
    user = data.user;
  }
  const service = serviceDatabase();
  const allowedStatuses = type === "recovery" ? ["invited", "active", "disabled"] : ["invited"];
  const { data: row, error: roleError } = await service.from("community_partners").select("status")
    .eq("user_id", user.id).maybeSingle();
  const isMemberRecovery = type === "recovery" && !row && communityDisplayName(user.user_metadata);
  if (roleError || !(row ? allowedStatuses.includes(row.status) : isMemberRecovery)) {
    jar.set(recoveryCookie, "", { ...recoveryOptions, maxAge: 0 });
    await db.auth.signOut({ scope: "local" });
    return false;
  }
  if (!retrying) {
    const retryUntil = String(Date.now() + recoveryLifetime * 1000);
    const signature = passwordRetrySignature(user.id, token, type, retryUntil).toString("hex");
    jar.set(recoveryCookie, retryUntil + "." + signature, recoveryOptions);
  }
  const updated = await db.auth.updateUser({ password });
  if (updated.error) throw updated.error;
  if (row?.status === "invited") {
    const activated = await service.from("community_partners").update({ status: "active" })
      .eq("user_id", user.id).eq("status", "invited").select("user_id").maybeSingle();
    if (!activated.data || activated.error) {
      throw activated.error || new Error("PARTNER_CHANGED");
    }
  }
  jar.set(recoveryCookie, "", { ...recoveryOptions, maxAge: 0 });
  return isMemberRecovery || row?.status === "disabled" ? "member" as const : true;
}

export async function setPartnerAccess(id: string, active: boolean) {
  const admin = await requireAdmin();
  if (admin.demo) return localSetPartner(id, active);
  const { data, error } = await serviceDatabase().from("community_partners")
    .update({ status: active ? "active" : "disabled" })
    .eq("user_id", id).eq("status", active ? "disabled" : "active").select("user_id").maybeSingle();
  if (error || !data) throw error || new Error("PARTNER_CHANGED");
}
