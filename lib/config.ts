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
  const fromLegacy = localDemo() && !Object.values(configured).some(Boolean);
  const contacts = fromLegacy ? {
    phone: "0913 194 666",
    address: "Cụm công nghiệp Quất Động, Thường Tín, Hà Nội",
    zalo: "https://zalo.me/1424710300967924670",
    messenger: "https://m.me/organicgreenHN",
  } : configured;
  return {
    ...contacts,
    phoneHref: contacts.phone ? "tel:" + contacts.phone.replace(/[^\d+]/g, "") : null,
    fromLegacy,
  };
}
