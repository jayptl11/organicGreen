import type { Metadata } from "next";
import { Suspense } from "react";
import { FloatingContact } from "@/components/floating-contact";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { FormValidation, RouteMain } from "@/components/form-validation";
import { SessionNotice } from "@/components/session-notice";
import { ConsultationProvider } from "@/components/consultation-dialog";
import { canIndex, localDemo, publicSiteOrigin } from "@/lib/config";
import { readChatAvailability } from "@/lib/ai-chat-availability";
import { SeasonalEffects } from "@/components/season-effects";
import { seasonSettings } from "@/lib/season";
import "./seasons.css";
import { readSection, readSiteContact } from "@/lib/site-content-data";
import { chatContactAllowlist } from "@/lib/chat-privacy";
import "./globals.css";
import "./brand.css";
import "./public-type.css";
import "./consultation.css";

export const revalidate = 60;

export function generateMetadata(): Metadata {
  const description = "Organic Green và Nam Thành. Thức ăn chăn nuôi cho gia súc, gia cầm và cộng đồng đối tác trang trại.";
  return {
    metadataBase: new URL(publicSiteOrigin() || (process.env.VERCEL_URL ? "https://" + process.env.VERCEL_URL : "http://localhost:5174")),
    title: { default: "Organic Green", template: "%s | Organic Green" },
    description,
    applicationName: "Organic Green",
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: "Organic Green", statusBarStyle: "default" },
    icons: {
      icon: { url: "/assets/app-icon-192.png", sizes: "192x192", type: "image/png" },
      apple: { url: "/assets/app-icon-180.png", sizes: "180x180" },
    },
    robots: { index: canIndex(), follow: canIndex() },
    openGraph: { siteName: "Organic Green", locale: "vi_VN", type: "website", description, images: ["/assets/home/toan-canh.webp"] },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="vi" data-scroll-behavior="smooth">
    <body>
      <ConsultationProvider demo={localDemo()}>
        <a href="#noi-dung" className="skip-link">Đến nội dung chính</a>
        <SiteNav />
        <RouteMain>{children}</RouteMain>
        <FormValidation />
        <Suspense fallback={null}><SessionNotice /></Suspense>
        {/* Keep footer links in the initial page HTML. */}
        <SiteFooter />
        <Suspense fallback={null}><SiteContactWidget /></Suspense>
      </ConsultationProvider>
    </body>
  </html>;
}

async function SiteContactWidget() {
  const [contact, season, chat] = await Promise.all([readSiteContact(), readSection("seasonal-effects"), readChatAvailability().catch(() => null)]);
  const phones = [
    { number: contact.phone, href: contact.phoneHref },
    { number: contact.backupPhone, href: contact.backupPhoneHref },
  ].filter((phone): phone is { number: string; href: string } => Boolean(phone.href));
  return <>
    <SeasonalEffects settings={seasonSettings(season.values)} demo={localDemo()} />
    <FloatingContact phones={phones} zalo={contact.zalo} messenger={contact.messenger} chatEnabled={Boolean(chat?.enabled)} chatName={chat?.name} greeting={chat?.greeting}
    publicContacts={chatContactAllowlist(contact)} />
  </>;
}
