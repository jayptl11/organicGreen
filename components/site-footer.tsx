import Link from "next/link";
import { ConsultationLink } from "./consultation-dialog";
import { localDemo } from "@/lib/config";
import { readSiteContact } from "@/lib/site-content-data";

export async function SiteFooter() {
  const { address, company, phone, phoneHref, backupPhone, backupPhoneHref, email, emailHref, zalo, messenger } = await readSiteContact();

  return <footer className="footer">
    <div className="wrap footer-main">
      <div className="footer-brand">
        <Link className="footer-logos" href="/" aria-label="NT Vina và Organic Green, trang chủ">
          <img className="footer-logo-nt" src="/assets/home/nt-vina-outro.webp" alt="" width={280} height={170} loading="lazy" />
          <span className="footer-logo-divider" aria-hidden="true" />
          <img className="footer-logo-og" src="/assets/organic-green.png" alt="" width={1007} height={235} loading="lazy" />
        </Link>
        <p>{company}</p>
        {address && <p>{address}</p>}
      </div>

      <nav aria-labelledby="footer-links-heading">
        <h2 id="footer-links-heading">Khám phá</h2>
        <ul className="footer-links">
          <li><Link href="/gioi-thieu">Giới thiệu</Link></li>
          <li><Link href="/san-pham">Sản phẩm</Link></li>
          <li><Link href="/kien-thuc">Kiến thức và tin tức</Link></li>
          <li><Link href="/cong-dong">Cộng đồng</Link></li>
          <li><Link href="/lien-he">Liên hệ</Link></li>
          <li><Link href="/tai-ve">Tải về</Link></li>
        </ul>
      </nav>

      <section className="footer-contact" aria-labelledby="footer-contact-heading">
        <h2 id="footer-contact-heading">Tư vấn chăn nuôi</h2>
        {phoneHref ? <a className="footer-phone" href={phoneHref}>{phone}</a> :
          <p>Gửi mã sản phẩm hoặc cho biết vật nuôi và giai đoạn nuôi.</p>}
        {backupPhoneHref && <p><a className="footer-phone" href={backupPhoneHref}>{backupPhone}</a></p>}
        {emailHref && <p className="footer-email"><a href={emailHref}>{email}</a></p>}
        <ConsultationLink className="button footer-cta">Nhận tư vấn <span aria-hidden="true">↗</span></ConsultationLink>
        {(zalo || messenger) && <div className="footer-social">
          {zalo && <a href={zalo} target="_blank" rel="noopener noreferrer">Zalo</a>}
          {messenger && <a href={messenger} target="_blank" rel="noopener noreferrer">Messenger</a>}
        </div>}
      </section>
    </div>

    <div className="wrap footer-bottom">
      <p>© {new Date().getUTCFullYear()} Organic Green</p>
      <Link href="/chinh-sach-bao-mat">Chính sách bảo mật</Link>
      <Link href="/quan-tri">Quản trị</Link>
      {localDemo() && <p className="footer-note">Bản nghiệm thu cục bộ · Sản phẩm và thông tin trong bản này dùng để kiểm thử.</p>}
    </div>
  </footer>;
}
