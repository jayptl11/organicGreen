import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { canIndex, localDemo } from "@/lib/config";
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
      <footer className="footer">
        <div className="wrap footer-main">
          <div><Link href="/" className="brand"><img src="/assets/organic-green.png" alt="Organic Green" width={161} height={38} /></Link>
            <p>Công ty TNHH Thực phẩm sạch Organic Green</p></div>
          <nav className="footer-links" aria-label="Liên kết cuối trang">
            <Link href="/gioi-thieu">Giới thiệu</Link><Link href="/san-pham">Sản phẩm</Link><Link href="/cong-dong">Cộng đồng</Link><Link href="/lien-he">Liên hệ</Link><Link href="/quan-tri">Quản trị</Link>
          </nav>
        </div>
        {localDemo() && <p className="wrap footer-note">Bản nghiệm thu cục bộ · Sản phẩm và thông tin trong bản này dùng để kiểm thử.</p>}
      </footer>
    </body>
  </html>;
}
