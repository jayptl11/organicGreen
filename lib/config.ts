import { legacyContacts } from "./contact-defaults";

export function localDemo() {
  return process.env.NODE_ENV === "development" && !process.env.VERCEL &&
    process.env.OG_LOCAL_DEMO === "1" && Boolean(process.env.OG_DEMO_SESSION_SECRET);
}

export function supabaseConnection() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

export function canIndex() {
  return process.env.OG_ALLOW_INDEXING === "1" && process.env.VERCEL_ENV !== "preview" && !localDemo();
}

export function publicSiteOrigin() {
  const configured = process.env.OG_SITE_URL?.trim();
  const productionDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const production = productionDomain ? `https://${productionDomain}` : undefined;
  const address = process.env.VERCEL_ENV === "preview" ? production || configured : configured || production;
  try {
    const url = new URL(address || "");
    if (url.protocol === "https:" || url.protocol === "http:") return url.origin;
  } catch {}
}

export function authSiteOrigin() {
  if (process.env.VERCEL_ENV !== "preview") return publicSiteOrigin();
  const previewHost = (process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL)?.trim();
  if (previewHost && /^[a-z0-9.-]+\.vercel\.app$/i.test(previewHost)) return `https://${previewHost}`;
}

function httpsUrl(input?: string) {
  if (!input) return null;
  try {
    const address = new URL(input);
    return address.protocol === "https:" ? address.toString() : null;
  } catch {
    return null;
  }
}

export function contactDetails() {
  const configured = {
    phone: process.env.OG_PHONE?.trim() || "",
    address: process.env.OG_ADDRESS?.trim() || "",
    zalo: httpsUrl(process.env.OG_ZALO_URL),
    messenger: httpsUrl(process.env.OG_MESSENGER_URL),
  };
  const contacts = { ...legacyContacts, phone: configured.phone || legacyContacts.phone,
    address: configured.address || legacyContacts.address, zalo: configured.zalo || legacyContacts.zalo,
    messenger: configured.messenger || legacyContacts.messenger };
  return {
    ...contacts,
    phoneHref: contacts.phone ? "tel:" + contacts.phone.replace(/[^\d+]/g, "") : null,
  };
}
