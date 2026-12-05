import { Mail, MapPin, Phone } from "lucide-react";
import { readSiteContact } from "@/lib/site-content-data";

export async function ProductContactLinks() {
  const { address, phone, phoneHref, backupPhone, backupPhoneHref, email, emailHref, zalo, messenger } = await readSiteContact();
  const hasPhone = phoneHref || backupPhoneHref;
  if (!address && !hasPhone && !emailHref && !zalo && !messenger) return null;

  return <div className="og-product-contact" role="group" aria-label="Liên hệ về sản phẩm">
    {address && <p className="og-product-contact-address"><MapPin size={17} aria-hidden="true" /><span>{address}</span></p>}
    <div className="og-product-contact-actions">
      {hasPhone && <div className="og-product-contact-phone" role="group" aria-label="Điện thoại tư vấn">
        <Phone size={20} aria-hidden="true" />
        <div className="og-product-contact-numbers">
          {phoneHref && <a href={phoneHref} aria-label={`Gọi ${phone}`}>{phone}</a>}
          {backupPhoneHref && <a href={backupPhoneHref} aria-label={`Gọi ${backupPhone}`}>{backupPhone}</a>}
        </div>
      </div>}
      {zalo && <a className="og-product-contact-icon og-product-contact-zalo" href={zalo} target="_blank" rel="noopener noreferrer"
        aria-label="Nhắn Zalo" title="Nhắn Zalo">Zalo</a>}
      {messenger && <a className="og-product-contact-icon" href={messenger} target="_blank" rel="noopener noreferrer"
        aria-label="Nhắn Messenger" title="Nhắn Messenger"><img src="/assets/messenger.svg" alt="" width={24} height={24} /></a>}
      {emailHref && <a className="og-product-contact-icon" href={emailHref} aria-label={`Gửi email đến ${email}`} title={email}>
        <Mail size={21} aria-hidden="true" />
      </a>}
    </div>
  </div>;
}
