import { Mail, MapPin, Phone } from "lucide-react";
import type { contactDisplay } from "@/lib/site-content";

export function ContactLinkList({ contact }: { contact: ReturnType<typeof contactDisplay> }) {
  if (!contact.address && !contact.phoneHref && !contact.backupPhoneHref && !contact.emailHref && !contact.zalo && !contact.messenger) return null;
  return <div className="contact-links">
    {contact.address && <p className="contact-info-row"><MapPin size={18} aria-hidden="true" /><span>{contact.address}</span></p>}
    {contact.emailHref && <p className="contact-info-row"><Mail size={18} aria-hidden="true" /><a className="inline-link" href={contact.emailHref}>{contact.email}</a></p>}
    <div className="product-actions contact-channel-buttons">
      {contact.phoneHref && <a className="button contact-phone-btn" href={contact.phoneHref}><Phone size={16} aria-hidden="true" /> Gọi {contact.phone}</a>}
      {contact.backupPhoneHref && <a className="button outline" href={contact.backupPhoneHref}><Phone size={16} aria-hidden="true" /> Gọi {contact.backupPhone}</a>}
      {contact.zalo && <a className="button outline contact-zalo-btn" href={contact.zalo} target="_blank" rel="noopener noreferrer">Nhắn Zalo</a>}
      {contact.messenger && <a className="button outline contact-messenger-btn" href={contact.messenger} target="_blank" rel="noopener noreferrer">Nhắn Messenger</a>}
    </div>
  </div>;
}
