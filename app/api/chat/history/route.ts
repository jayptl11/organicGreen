import { background, track } from "@/lib/chat-insights";
import { recordChatEvent } from "@/lib/chat-metrics";
import { NextResponse } from "next/server";
import { chatHistoryId } from "@/lib/ai-chat-session";
import { chatHistoryPage } from "@/lib/chat-history";
import { chatHistoryOwner, listChatSessions, ownerHistoryPageSize, readChatTurns } from "@/lib/chat-history-data";

const headers = { "Cache-Control": "private, no-store" };
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers });

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("id");
  const rawBefore = params.get("before");
  const before = rawBefore === null ? undefined : Number(rawBefore);
  if ((id !== null && !chatHistoryId.test(id)) || (before !== undefined && (!Number.isSafeInteger(before) || before < 1))) {
    return json({ error: "Yêu cầu lịch sử chat chưa hợp lệ." }, 400);
  }

  try {
    const owner = await chatHistoryOwner(request);
    const opened=params.get("opened");
    if(opened && chatHistoryId.test(opened)){background(()=>track("open",opened,{},opened));await recordChatEvent(opened,"open",opened).catch(()=>{});}
    if (!owner) return id ? json({ error: "Đăng nhập để mở lịch sử chat." }, 401) : json({ signedIn: false, sessions: [], hasMore: false });
    if (id) {
      const result = await readChatTurns(owner, id, 12, before);
      if (!result) return json({ error: "Không tìm thấy cuộc chat." }, 404);
      const { session: { title, updated_at }, turns } = result;
      return json({ session: { id, title, updated_at }, before: result.before,
        messages: turns.flatMap(turn => [{ role: "user", content: turn.question }, turn.reply]) });
    }
    const result = await listChatSessions(owner, chatHistoryPage(params.get("page")), ownerHistoryPageSize);
    return json({ signedIn: true, account: owner, hasMore: result.hasMore,
      sessions: result.sessions.map(({ id, title, updated_at }) => ({ id, title, updated_at })) });
  } catch {
    return json({ error: "Chưa tải được lịch sử chat. Vui lòng thử lại." }, 503);
  }
}
