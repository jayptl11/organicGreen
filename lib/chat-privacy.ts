export type PublicChatContacts = { numbers: string[]; emails: string[]; links: string[] };
const chatSecretPattern = /\b(?:sb_secret_|sb_publishable_|sk-|ghp_|gho_)[\w-]{8,}\b|\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/gu;

export function chatContactAllowlist(contact: {
  phone: string; backupPhone: string; taxCode: string; email: string; zalo: string; messenger: string;
}): PublicChatContacts {
  return {
    numbers: [contact.phone, contact.backupPhone, contact.taxCode].map(contactDigits).filter(Boolean),
    emails: [contact.email.trim().toLowerCase()].filter(Boolean),
    links: [contact.zalo.trim(), contact.messenger.trim()].filter(Boolean),
  };
}

export function contactDigits(value: string) {
  return value.replace(/[^\d]/g, "");
}

export function maskChatSecrets(input: string) {
  return input.normalize("NFC").replace(/[\p{Cf}\u0000-\u0008\u000b-\u001f]/gu, "")
    .replace(chatSecretPattern, "[thông tin riêng]")
    .replace(/([?&#](?:access_token|refresh_token|token_hash|password|api_key)=)[^\s&#<>]+/giu, "$1[thông tin riêng]");
}

export function maskChatIdentifiers(input: string, publicContacts?: PublicChatContacts) {
  const maskLink = (link: string) => publicContacts?.links.includes(link.replace(/[.,;:!?)]*$/, "")) ? link : "[đường dẫn]";
  return input.normalize("NFC").replace(/[\p{Cf}\u0000-\u0008\u000b-\u001f]/gu, "")
    .replace(/(?:\b(?:https?:\/\/|www\.)|\b(?:zalo\.me|m\.me|t\.me)\/)[^\s<>]+|[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}|\b(?:[a-z0-9-]+\.)+(?:com|vn|net|org|io|co|me|edu)\b(?:\/[^\s<>]*)?/giu,
      value => value.includes("@") && !/^https?:\/\//i.test(value)
        ? publicContacts?.emails.includes(value.toLowerCase()) ? value : "[email]"
        : maskLink(value))
    .replace(chatSecretPattern, "[thông tin riêng]")
    .replace(/(?<![\p{L}\p{N}])(?:\+\d(?:[ ().-]*\d){7,14}|(?:0|84)(?:[ ().-]*\d){8,10}|\d{9,15})(?![\p{L}\p{N}])/gu,
      value => publicContacts?.numbers.includes(contactDigits(value)) ? value : "[số điện thoại]");
}
