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
  const isAdminInner = path.startsWith("/quan-tri") && path !== "/quan-tri/dang-nhap" && path !== "/quan-tri/dat-mat-khau";
  const isPartnerProtected = path === "/cong-dong/ho-so" || path === "/cong-dong/bai-cua-toi" || path === "/cong-dong/viet-bai";
  function forwardRequest() {
    const headers = new Headers(request.headers);
    headers.delete("x-og-admin-next");
    headers.delete("x-og-partner-next");
    if (isAdminInner) headers.set("x-og-admin-next", path + request.nextUrl.search);
    if (isPartnerProtected) headers.set("x-og-partner-next", path + request.nextUrl.search);
    return NextResponse.next({ request: { headers } });
  }
  if (!config || localDemo()) return forwardRequest();
  let response = forwardRequest();
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(updates, headers = {}) {
        updates.forEach(({ name, value }) => request.cookies.set(name, value));
        response = forwardRequest();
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
