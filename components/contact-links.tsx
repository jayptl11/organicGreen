import type { contactDisplay } from "@/lib/site-content";

export function ContactLinkList({ contact }: { contact: ReturnType<typeof contactDisplay> }) {
  if (!contact.address && !contact.phoneHref && !contact.backupPhoneHref && !contact.emailHref && !contact.zalo && !contact.messenger) return null;
  return <div className="contact-links">
    {contact.address && <p>{contact.address}</p>}
    {contact.emailHref && <p><a className="inline-link" href={contact.emailHref}>{contact.email}</a></p>}
    <div className="product-actions">
      {contact.phoneHref && <a className="button outline" href={contact.phoneHref}>Gọi {contact.phone}</a>}
      {contact.backupPhoneHref && <a className="button outline" href={contact.backupPhoneHref}>Gọi {contact.backupPhone}</a>}
      {contact.zalo && <a className="button outline" href={contact.zalo} target="_blank" rel="noopener">Zalo</a>}
      {contact.messenger && <a className="button outline" href={contact.messenger} target="_blank" rel="noopener">Messenger</a>}
    </div>
    {contact.fromLegacy && <p className="og-public-source contact-source">Theo <a href="https://namthanhfeed.com/" target="_blank" rel="noopener">website Nam Thành Feed</a></p>}
  </div>;
}
