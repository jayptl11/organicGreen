import { cookies } from "next/headers";
import { chatHistoryId } from "@/lib/ai-chat-session";
import { rateChat } from "@/lib/chat-metrics";

export async function POST(request: Request) {
  const token = (await cookies()).get("og_ai_session")?.value;
  if (!token || request.headers.get("origin") !== new URL(request.url).origin)
    return new Response(null, { status: 403 });
  const data = await request.json().catch(() => null);
  if (typeof data?.rating !== "boolean" || !chatHistoryId.test(data.id)) return new Response(null, { status: 400 });
  const ok = await rateChat(token, data.id, data.rating);
  return new Response(null, { status: ok ? 204 : 404 });
}
