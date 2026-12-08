import { cache } from "react";
import { unstable_cache } from "next/cache";
import { contactDetails, localDemo } from "./config";
import { demoSiteContent } from "./local-store";
import { contactDisplay, sectionFields, type SectionContent, type SectionKey } from "./site-content";
import { publicDatabase } from "./supabase";

type ContentRow = { section: string; content: Record<string, unknown>; revision: number };
export const siteContentTag = "og-site-content";

const readPublishedContent = unstable_cache(async (): Promise<ContentRow[]> => {
  const db = publicDatabase();
  if (!db) return [];
  const { data, error } = await db.from("site_content").select("section,content,revision");
  if (error) throw error;
  return data as ContentRow[];
}, [siteContentTag], { tags: [siteContentTag], revalidate: 60 });

const readSiteContent = cache(async () => localDemo() ? demoSiteContent() : readPublishedContent().catch(() => []));

export function resolveSiteContent<K extends SectionKey>(key: K, row?: Pick<ContentRow, "content" | "revision">): SectionContent<K> {
  const contacts = key === "contact-details" ? contactDetails() : null;
  const values = Object.fromEntries(sectionFields(key).map(([name, field]) => {
    const saved = row?.content[name];
    const config = contacts && name in contacts ? contacts[name as keyof typeof contacts] : null;
    return [name, typeof saved === "string" ? saved : typeof config === "string" ? config : field.value];
  }));
  return { values: values as SectionContent<K>["values"], revision: row?.revision ?? 0 };
}

export async function readSection<K extends SectionKey>(key: K): Promise<SectionContent<K>> {
  const rows = await readSiteContent();
  return resolveSiteContent(key, rows.find((row) => row.section === key));
}

export async function readSections<K extends SectionKey>(keys: readonly K[]): Promise<{ [P in K]: SectionContent<P> }> {
  const rows = await readSiteContent();
  return Object.fromEntries(keys.map(key => [key, resolveSiteContent(key, rows.find(row => row.section === key))])) as
    { [P in K]: SectionContent<P> };
}

export async function readSiteContact() {
  const { values } = await readSection("contact-details");
  return contactDisplay(values);
}
