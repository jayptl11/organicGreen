import { readFile } from "node:fs/promises";
import { localDemo } from "@/lib/config";
import { demoUploadPath } from "@/lib/local-store";

export async function GET(_request: Request, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;
  if (!localDemo() || !/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(filename)) return new Response(null, { status: 404 });
  try {
    const image = await readFile(demoUploadPath(filename));
    const ext = filename.split(".").pop();
    return new Response(new Uint8Array(image), {
      headers: { "Content-Type": "image/" + (ext === "jpg" ? "jpeg" : ext), "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
