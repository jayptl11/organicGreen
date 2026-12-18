import { isIP } from "node:net";

function expandIpv6(address: string): string | null {
  const withoutZone = address.split("%")[0].toLowerCase();
  const [leftRaw, rightRaw, extra] = withoutZone.split("::");
  if (extra !== undefined) return null;
  const parsePart = (part: string) => {
    if (!part) return [] as string[];
    const pieces = part.split(":");
    const last = pieces.at(-1);
    if (last && last.includes(".")) {
      const octets = last.split(".").map(Number);
      if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
      const hi = ((octets[0] << 8) | octets[1]).toString(16);
      const lo = ((octets[2] << 8) | octets[3]).toString(16);
      pieces.splice(pieces.length - 1, 1, hi, lo);
    }
    if (pieces.some((piece) => !/^[0-9a-f]{1,4}$/.test(piece))) return null;
    return pieces.map((piece) => piece.padStart(4, "0"));
  };
  const left = parsePart(leftRaw);
  const right = rightRaw !== undefined ? parsePart(rightRaw) : [];
  if (!left || !right) return null;
  if (rightRaw === undefined) return left.length === 8 ? left.slice(0, 4).join(":") + "::/64" : null;
  const missing = 8 - left.length - right.length;
  if (missing < 1) return null;
  const full = [...left, ...Array<string>(missing).fill("0000"), ...right];
  return full.slice(0, 4).join(":") + "::/64";
}

export function normalizeClientIp(raw?: string | null): string | null {
  if (!raw) return null;
  for (const part of raw.split(",")) {
    const candidate = part.trim().replace(/^\[|\]$/g, "");
    const version = isIP(candidate);
    if (version === 4) return candidate;
    if (version === 6) {
      const mapped = candidate.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
      if (mapped && isIP(mapped[1]) === 4) return mapped[1];
      return expandIpv6(candidate) ?? candidate.toLowerCase();
    }
  }
  return null;
}

export function extractClientIp(requestHeaders: Headers): string {
  if (process.env.VERCEL === "1") {
    return normalizeClientIp(requestHeaders.get("x-vercel-forwarded-for"))
      ?? normalizeClientIp(requestHeaders.get("x-real-ip"))
      ?? normalizeClientIp(requestHeaders.get("x-forwarded-for"))
      ?? "unknown";
  }
  return normalizeClientIp(requestHeaders.get("cf-connecting-ip"))
    ?? normalizeClientIp(requestHeaders.get("x-real-ip"))
    ?? normalizeClientIp(requestHeaders.get("x-forwarded-for"))
    ?? "unknown";
}
