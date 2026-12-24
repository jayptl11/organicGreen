import { communityMemberSession } from "@/lib/community-auth";

export async function GET() {
  const member = await communityMemberSession().catch(() => null);
  return Response.json(member ? { id: member.id, displayName: member.displayName, avatar: member.avatar, admin: member.admin } : null,
    { headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
}
