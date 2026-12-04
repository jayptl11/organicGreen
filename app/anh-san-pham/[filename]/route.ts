import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { adminSession } from "@/lib/auth";
import { localDemo } from "@/lib/config";
import { demoUploadPath } from "@/lib/local-store";
import { hasMp4Header, siteVideoFilename, siteVideoMime, validSiteVideoSize } from "@/lib/site-video";

type RouteParams = { params: Promise<{ filename: string }> };

export async function GET(request: Request, { params }: RouteParams) {
  const { filename } = await params;
  const video = siteVideoFilename.test(filename);
  if (!localDemo() || (!video && !/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(filename))) return new Response(null, { status: 404 });
  try {
    const bytes = new Uint8Array(await readFile(demoUploadPath(filename)));
    const ext = filename.split(".").pop();
    const headers = new Headers({ "Content-Type": video ? siteVideoMime : "image/" + (ext === "jpg" ? "jpeg" : ext),
      "X-Content-Type-Options": "nosniff" });
    if (video) {
      headers.set("Accept-Ranges", "bytes");
      const range = request.headers.get("Range");
      if (range) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(range);
        const start = match ? Number(match[1]) : bytes.length;
        const end = match?.[2] ? Math.min(Number(match[2]), bytes.length - 1) : bytes.length - 1;
        if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${bytes.length}` } });
        headers.set("Content-Range", `bytes ${start}-${end}/${bytes.length}`);
        headers.set("Content-Length", String(end - start + 1));
        return new Response(bytes.subarray(start, end + 1), { status: 206, headers });
      }
    }
    headers.set("Content-Length", String(bytes.length));
    return new Response(bytes, { headers });
  } catch {
    return new Response(null, { status: 404 });
  }
}

export async function PUT(request: Request, { params }: RouteParams) {
  const { filename } = await params;
  if (!localDemo() || !siteVideoFilename.test(filename)) return new Response(null, { status: 404 });
  if (!(await adminSession())?.demo) return new Response(null, { status: 403 });
  const length = request.headers.get("Content-Length");
  if (length && !validSiteVideoSize(Number(length))) return new Response(null, { status: 413 });
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (!validSiteVideoSize(bytes.length) || !hasMp4Header(bytes)) return new Response(null, { status: 415 });
  const path = demoUploadPath(filename);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes, { flag: "wx" });
  return new Response(null, { status: 201 });
}
