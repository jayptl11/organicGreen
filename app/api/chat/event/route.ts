import { chatHistoryId } from "@/lib/ai-chat-session";
import { track } from "@/lib/chat-insights";
import { publishedProduct } from "@/lib/data";

export async function POST(request: Request) {
  const reject = () => new Response(null, { status: 400 });
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    !request.headers.get("content-type")?.includes("application/json") ||
    Number(request.headers.get("content-length") ?? 9999) > 650
  )
    return reject();
  const data = await request.json().catch(() => null);
  if (
    !data ||
    typeof data.id !== "string" ||
    typeof data.visit !== "string" ||
    !chatHistoryId.test(data.visit) ||
    !chatHistoryId.test(data.id) ||
    !["form", "view", "phone", "zalo", "messenger"].includes(data.kind)
  )
    return reject();
  const item =
    typeof data.slug === "string" && /^[a-z0-9_-]{1,160}$/i.test(data.slug)
      ? await publishedProduct(data.slug)
      : null;
  if (data.kind === "view" && !item) return reject();
  await track(
    data.kind,
    data.visit,
    {
      codes: item ? [item.code] : [],
      intent: data.kind === "form" && ["dealer", "price"].includes(data.intent) ? data.intent : undefined,
    },
    data.id,
  ).catch(() => {});
  return new Response(null, { status: 204 });
}
