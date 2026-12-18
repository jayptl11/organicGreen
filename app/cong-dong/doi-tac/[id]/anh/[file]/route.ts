import { communityFilename } from "@/lib/community-data";
import { readProfileAvatar } from "@/lib/community-profile";
import { uuid } from "@/lib/data";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params;
  const baseHeaders = { "X-Content-Type-Options": "nosniff" };
  if (!uuid.test(id) || !communityFilename.test(file)) {
    return new Response(null, { status: 404, headers: { ...baseHeaders, "Cache-Control": "private, no-store" } });
  }
  const avatar = await readProfileAvatar(id, file);
  if (!avatar) return new Response(null, { status: 404, headers: { ...baseHeaders, "Cache-Control": "private, no-store" } });
  const cacheControl = avatar.isPublic ? "public, max-age=300, stale-while-revalidate=600" : "private, no-store";
  return new Response(avatar.blob, { headers: { ...baseHeaders, "Cache-Control": cacheControl, "Content-Type": avatar.blob.type } });
}
