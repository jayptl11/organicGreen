type EmailContacts = {
  phone: string;
  backupPhone: string;
  email: string;
  address: string;
  zalo: string;
  messenger: string;
};

export function escapeEmailHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch] ?? ch);
}

export function emailButton(label: string, href: string) {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0;">
  <tr><td bgcolor="#28553b" style="border-radius:9px;">
    <a href="${escapeEmailHtml(href)}" style="display:inline-block;padding:13px 20px;border:1px solid #28553b;border-radius:9px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;">${escapeEmailHtml(label)}</a>
  </td></tr>
</table>`;
}

export function renderOrganicEmail({ title, preview, bodyHtml, siteUrl, company, contacts }: {
  title: string;
  preview: string;
  bodyHtml: string;
  siteUrl?: string;
  company: string;
  contacts: EmailContacts;
}) {
  const link = (label: string, href: string) =>
    `<a href="${escapeEmailHtml(href)}" style="color:#28553b;font-weight:bold;text-decoration:underline;overflow-wrap:anywhere;">${escapeEmailHtml(label)}</a>`;
  const phoneLinks = [contacts.phone, contacts.backupPhone]
    .filter(Boolean).map(number => link(number, "tel:" + number.replace(/[^\d+]/g, ""))).join(" &middot; ");
  const channels = [
    contacts.zalo && link("Zalo", contacts.zalo),
    contacts.messenger && link("Facebook Messenger", contacts.messenger),
    siteUrl && link("Website", siteUrl),
  ].filter(Boolean).join(" &middot; ");
  const logo = siteUrl
    ? `<img src="${escapeEmailHtml(siteUrl)}/assets/organic-green.png" alt="Organic Green" width="188" height="44" style="display:block;width:188px;max-width:100%;height:auto;color:#214332;font-size:22px;font-weight:bold;">`
    : `<strong style="color:#214332;font-size:22px;">Organic Green</strong>`;

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeEmailHtml(title)} | Organic Green</title>
</head>
<body style="margin:0;padding:0;background-color:#f0f4eb;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeEmailHtml(preview)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f0f4eb;">
    <tr><td align="center" style="padding:20px 12px;">
      <!--[if mso]><table role="presentation" width="560" align="center"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;border:1px solid #d6e3d2;border-radius:16px;background-color:#ffffff;color:#193729;font:16px/1.55 Arial,sans-serif;">
        <tr><td style="padding:22px 22px 18px;border-bottom:1px solid #e1eadc;">${logo}</td></tr>
        <tr><td style="padding:24px 22px;">
          <h1 style="margin:0 0 14px;color:#193729;font-size:26px;line-height:1.2;">${escapeEmailHtml(title)}</h1>
          ${bodyHtml}
        </td></tr>
        <tr><td style="padding:18px 22px;border-top:1px solid #d6e3d2;border-radius:0 0 16px 16px;background-color:#f5f8f1;color:#405448;font-size:13px;line-height:1.65;">
          <strong style="display:block;color:#193729;font-size:14px;">${escapeEmailHtml(company)}</strong>
          ${contacts.address ? `<div>${escapeEmailHtml(contacts.address)}</div>` : ""}
          ${phoneLinks ? `<div>Hotline ${phoneLinks}</div>` : ""}
          ${contacts.email ? `<div>${link(contacts.email, "mailto:" + contacts.email)}</div>` : ""}
          ${channels ? `<div style="margin-top:7px;">${channels}</div>` : ""}
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>
`;
}
