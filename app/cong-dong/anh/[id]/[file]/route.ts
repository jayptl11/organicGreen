import { communityFilename, readCommunityImage } from "@/lib/community-data";
import { demoIllustration } from "@/lib/community-local";
import { localDemo } from "@/lib/config";
import { uuid } from "@/lib/data";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params;
  if (!uuid.test(id) || (!communityFilename.test(file) && !(localDemo() && file === demoIllustration))) return new Response(null, { status: 404 });
  const image = await readCommunityImage(id, file);
  return image ? new Response(image, {
    headers: {
      "Content-Type": file.endsWith(".png") ? "image/png" : file.endsWith(".jpg") ? "image/jpeg" : "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  }) : new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
}
