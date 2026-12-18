import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { extractClientIp } from "./client-ip";
import { localDemo } from "./config";
import { serviceDatabase } from "./supabase";

type Form = "consultation" | "partner-application" | "community-comment" | "community-like" | "admin-reset" | "partner-reset";

export async function acceptPublicForm(form: Form) {
  if (localDemo()) return true;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Missing public form configuration");
  const requestHeaders = await headers();
  const ip = extractClientIp(requestHeaders);
  const visitor = createHmac("sha256", secret).update("og-public-form-v1\0" + ip).digest("hex");
  const db = serviceDatabase();
  const v2 = await db.rpc("og_accept_public_form_v2", { p_form: form, p_visitor: visitor });
  if (!v2.error) return v2.data === true;
  if (v2.error.code === "23514" && form === "partner-reset") {
    const fallback = await db.rpc("og_accept_public_form_v2", { p_form: "admin-reset", p_visitor: visitor });
    if (!fallback.error) return fallback.data === true;
  }
  if (v2.error.code === "PGRST202") {
    if (form === "consultation" || form === "partner-application") {
      const legacy = await db.rpc("og_accept_public_form", { p_form: form, p_visitor: visitor });
      if (legacy.error) throw legacy.error;
      return legacy.data === true;
    }
    console.warn("organic_green_missing_migration", { rpc: "og_accept_public_form_v2", form });
    return true;
  }
  throw v2.error;
}
