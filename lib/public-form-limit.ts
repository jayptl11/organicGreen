import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { localDemo } from "./config";
import { serviceDatabase } from "./supabase";

type Form = "consultation" | "partner-application";

export async function acceptPublicForm(form: Form) {
  if (localDemo()) return true;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Missing public form configuration");
  const requestHeaders = await headers();
  const forwarded = process.env.VERCEL === "1" ? requestHeaders.get("x-vercel-forwarded-for")?.trim() : undefined;
  const ip = forwarded && isIP(forwarded) ? forwarded.toLowerCase() : "unknown";
  const visitor = createHmac("sha256", secret).update("og-public-form-v1\0" + ip).digest("hex");
  const { data, error } = await serviceDatabase().rpc("og_accept_public_form", { p_form: form, p_visitor: visitor });
  if (error) throw error;
  return data === true;
}
