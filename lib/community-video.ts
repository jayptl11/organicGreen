import { createReadStream } from "node:fs";
import { open, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { communityVideoBucket, communityVideoLimit } from "./community";
import { localCommunityVideo } from "./community-local";
import { localDemo } from "./config";
import { serviceDatabase } from "./supabase";

export const videoHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export function videoObject(author: string, post: string, file: string) {
  return `${author}/${post}/${file}`;
}

export function isMp4(bytes: Uint8Array) {
  if (bytes.length < 12) return false;
  const header = Buffer.from(bytes.subarray(0, 12));
  return header.readUInt32BE() >= 16 && header.toString("ascii", 4, 8) === "ftyp" && header.toString("ascii", 8, 12) !== "qt  ";
}

export async function checkCommunityVideo(author: string, id: string, file: string) {
  if (localDemo()) {
    try {
      const handle = await open(localCommunityVideo(author, id, file));
      try {
        const { size } = await handle.stat();
        const { buffer, bytesRead } = await handle.read({ buffer: Buffer.alloc(12), position: 0 });
        return size <= communityVideoLimit && isMp4(buffer.subarray(0, bytesRead));
      } finally { await handle.close(); }
    } catch { return false; }
  }
  const bucket = serviceDatabase().storage.from(communityVideoBucket);
  const path = videoObject(author, id, file);
  const { data: info, error } = await bucket.info(path);
  if (error || !info.size || info.size > communityVideoLimit || info.contentType !== "video/mp4") return false;
  const signed = await bucket.createSignedUrl(path, 60);
  if (signed.error) return false;
  const response = await fetch(signed.data.signedUrl, { headers: { Range: "bytes=0-11" }, cache: "no-store" });
  if (!response.ok || !response.body) return false;
  const reader = response.body.getReader();
  const sample = Buffer.alloc(12);
  let copied = 0;
  try {
    while (copied < sample.length) {
      const { done, value } = await reader.read();
      if (done) break;
      const part = value.subarray(0, sample.length - copied);
      sample.set(part, copied);
      copied += part.length;
    }
  } finally { await reader.cancel().catch(() => {}); }
  return isMp4(sample.subarray(0, copied));
}

export async function videoResponse(author: string, id: string, file: string, request: Request) {
  if (!localDemo()) {
    const { data, error } = await serviceDatabase().storage.from(communityVideoBucket)
      .createSignedUrl(videoObject(author, id, file), 300);
    return error ? new Response(null, { status: 404, headers: videoHeaders }) :
      new Response(null, { status: 307, headers: { ...videoHeaders, Location: data.signedUrl } });
  }

  const path = localCommunityVideo(author, id, file);
  const stored = await stat(path).catch(() => null);
  if (!stored?.isFile()) return new Response(null, { status: 404, headers: videoHeaders });
  const { size } = stored;
  const range = request.headers.get("range");
  const match = range?.match(/^bytes=(\d*)-(\d*)$/);
  const start = match ? (match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))) : 0;
  const end = match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (range && (!match || (!match[1] && !match[2]) || start > end)) {
    return new Response(null, { status: 416, headers: { ...videoHeaders, "Content-Range": `bytes */${size}` } });
  }
  const headers = new Headers({ ...videoHeaders, "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": String(end - start + 1) });
  if (range) headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  const stream = request.method === "HEAD" ? null : Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream<Uint8Array>;
  return new Response(stream, { status: range ? 206 : 200, headers });
}
