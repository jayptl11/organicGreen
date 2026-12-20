import { timingSafeEqual } from "node:crypto";
import { runAIPost } from "@/lib/ai-post-runner";
import { mainAIPostSlot } from "@/lib/ai-post-config";
import { uuid } from "@/lib/data";

export const maxDuration = 150;

export async function POST(request: Request) {
  const secret = process.env.OG_AI_POSTS_CRON_SECRET;
  const auth = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || secret.length < 32 || auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const payload = await request.json().catch(() => null);
    const slot = payload?.slot ?? mainAIPostSlot;
    if (typeof slot !== "string" || (slot !== mainAIPostSlot && !uuid.test(slot))) {
      return Response.json({ error: "Invalid schedule" }, { status: 400 });
    }
    const status = await runAIPost(undefined, false, slot);
    return Response.json({ status }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ status: "error" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
