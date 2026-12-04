export const siteVideoBucket = "site-videos";
export const siteVideoMaxMb = 25;
export const siteVideoMaxBytes = siteVideoMaxMb * 1024 * 1024;
export const siteVideoMime = "video/mp4";
export const siteVideoFilename = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.mp4$/;

export function validSiteVideoSize(size: number) {
  return Number.isSafeInteger(size) && size >= 12 && size <= siteVideoMaxBytes;
}

export function hasMp4Header(bytes: Uint8Array) {
  return bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
}
