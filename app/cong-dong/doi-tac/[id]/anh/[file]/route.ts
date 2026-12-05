import { communityFilename } from "@/lib/community-data";
import { readProfileAvatar } from "@/lib/community-profile";
import { uuid } from "@/lib/data";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params;
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!uuid.test(id) || !communityFilename.test(file)) return new Response(null, { status: 404, headers });
  const avatar = await readProfileAvatar(id, file);
  return avatar ? new Response(avatar, { headers: { ...headers, "Content-Type": avatar.type } }) : new Response(null, { status: 404, headers });
}
