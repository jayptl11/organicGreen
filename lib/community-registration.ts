const emailAtom = String.raw`[A-Za-z0-9!#$%&'*+\x2F=?^_\x60\x7B\x7C\x7D~\x2D]+`;
const domainLabel = String.raw`[A-Za-z0-9](?:[A-Za-z0-9\x2D]{0,61}[A-Za-z0-9])?`;
const domainSuffix = String.raw`(?:[A-Za-z]{2,63}|[xX][nN]--[A-Za-z0-9](?:[A-Za-z0-9\x2D]{0,57}[A-Za-z0-9])?)`;

export const registrationEmailPattern = String.raw`(?=[^@]{1,64}@)${emailAtom}(?:\.${emailAtom})*@(?:${domainLabel}\.)+${domainSuffix}`;
export const registrationPhonePattern = String.raw`(?:0|\+84)[ .\x2D]*(?:[35789](?:[ .\x2D]*[0-9]){8}|2(?:[ .\x2D]*[0-9]){9})`;

const email = new RegExp(`^(?:${registrationEmailPattern})$`, "u");
const phone = new RegExp(`^(?:${registrationPhonePattern})$`, "u");

export function isRegistrationEmail(value: string) {
  return value.length <= 254 && email.test(value);
}

export function registrationPhone(value: string) {
  if (value.length > 25 || !phone.test(value)) return null;
  return value.replace(/[ .-]/g, "").replace(/^0/, "+84");
}

export type CommunityRegistrationDetails = { name: string; fullName: string; phone: string };
