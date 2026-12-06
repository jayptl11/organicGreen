import type { Metadata } from "next";
import { FloatingContact } from "@/components/floating-contact";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { canIndex } from "@/lib/config";
import { readAISettings } from "@/lib/ai-store";
import { readSiteContact } from "@/lib/site-content-data";
import "./globals.css";
import "./brand.css";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const url = process.env.OG_SITE_URL;
  const description = "Organic Green và Nam Thành. Thức ăn chăn nuôi cho gia súc, gia cầm và cộng đồng đối tác trang trại.";
  return {
    metadataBase: new URL(url || (process.env.VERCEL_URL ? "https://" + process.env.VERCEL_URL : "http://localhost:5174")),
    title: { default: "Organic Green", template: "%s | Organic Green" },
    description,
    applicationName: "Organic Green",
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: "Organic Green", statusBarStyle: "default" },
    icons: { apple: { url: "/assets/app-icon-180.png", sizes: "180x180" } },
    robots: { index: canIndex(), follow: canIndex() },
    openGraph: { siteName: "Organic Green", locale: "vi_VN", type: "website", description, images: ["/assets/home/toan-canh.webp"] },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="vi">
    <body>
      <a href="#noi-dung" className="skip-link">Đến nội dung chính</a>
      <SiteNav />
      <main id="noi-dung">{children}</main>
      <SiteFooter />
      <SiteContactWidget />
    </body>
  </html>;
}

async function SiteContactWidget() {
  const [contact, ai] = await Promise.all([readSiteContact(), readAISettings().catch(() => null)]);
  const phones = [
    { number: contact.phone, href: contact.phoneHref },
    { number: contact.backupPhone, href: contact.backupPhoneHref },
  ].filter((phone): phone is { number: string; href: string } => Boolean(phone.href));
  return <FloatingContact phones={phones} zalo={contact.zalo} messenger={contact.messenger} chatEnabled={Boolean(ai?.chat_enabled)} />;
}
