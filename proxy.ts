import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { localDemo, supabaseConnection } from "@/lib/config";
import removedArticleSlugs from "@/content/removed-website-article-slugs.json";

const removedArticles = new Set(removedArticleSlugs);

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path.startsWith("/kien-thuc/")) {
    return removedArticles.has(path.slice("/kien-thuc/".length))
      ? NextResponse.rewrite(new URL("/404", request.url), { status: 404 }) : NextResponse.next();
  }
  const config = supabaseConnection();
  if (!config || localDemo()) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(updates, headers = {}) {
        updates.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        updates.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        for (const [name, value] of Object.entries(headers)) {
          if (typeof value === "string") response.headers.set(name, value);
        }
      },
    },
  });
  await supabase.auth.getClaims();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/quan-tri/:path*", "/cong-dong/:path*", "/kien-thuc/:slug"] };
