import { requireAdmin } from "./auth";
import type { PartnerApplication, PartnerApplicationInput } from "./community";
import { localApplyAsPartner, localPartnerApplications, localReviewPartnerApplication } from "./community-local";
import { localDemo, supabaseConnection } from "./config";
import { serviceDatabase } from "./supabase";

const table = "community_partner_applications";
const fields = "id,display_name,email,phone,farm_name,status,created_at";

export function partnerRegistrationAvailable() {
  return localDemo() || Boolean(supabaseConnection() && process.env.SUPABASE_SECRET_KEY);
}

export async function applyAsPartner(input: PartnerApplicationInput) {
  if (localDemo()) return localApplyAsPartner(input);
  const db = serviceDatabase();
  const existing = await db.from("community_partners").select("user_id").eq("email", input.email).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) return;
  const { error } = await db.from(table).upsert(input, { onConflict: "email", ignoreDuplicates: true });
  if (error) throw error;
}

export async function partnerApplicationsForAdmin() {
  const admin = await requireAdmin();
  if (admin.demo) return localPartnerApplications();
  const { data, error } = await admin.db.from(table).select(fields)
    .order("reviewed_at", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false }).limit(100);
  if (error?.code === "PGRST205" || error?.code === "42P01") return null;
  if (error) throw error;
  return data as PartnerApplication[];
}

export async function reviewPartnerApplication(id: string, status: "approved" | "declined", retry: boolean) {
  const admin = await requireAdmin();
  if (admin.demo) return localReviewPartnerApplication(id, status, retry);
  const applications = serviceDatabase().from(table);
  const query = retry ? applications.select(fields).eq("status", "approved")
    : applications.update({ status, reviewed_at: new Date().toISOString() }).eq("status", "pending").select(fields);
  const { data, error } = await query.eq("id", id).maybeSingle();
  if (error) throw error;
  return data as PartnerApplication | null;
}
