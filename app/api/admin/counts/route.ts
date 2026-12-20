import { readAdminCounts } from "@/lib/admin-dashboard";
import { adminSession } from "@/lib/auth";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

export async function GET() {
  try {
    const session = await adminSession();
    if (!session) return Response.json(null, { status: 401, headers });
    return Response.json(await readAdminCounts(session), { headers });
  } catch {
    return Response.json(null, { status: 503, headers });
  }
}
