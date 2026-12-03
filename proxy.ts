import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, safeEqual, sessionToken } from "./lib/session";

/**
 * Password-protects the dashboard and its API. The cron and extension endpoints
 * are excluded here because they authenticate with their own bearer tokens.
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (
    pathname === "/login" ||
    pathname === "/demo" ||
    pathname === "/api/login" ||
    pathname.startsWith("/api/cron/") ||
    pathname.startsWith("/api/extension/")
  ) {
    return NextResponse.next();
  }

  if (!process.env.DASHBOARD_PASSWORD) {
    if (process.env.NODE_ENV === "production") {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "DASHBOARD_PASSWORD is not set — dashboard locked" }, { status: 503 });
      }
      const url = req.nextUrl.clone();
      url.pathname = "/setup";
      return NextResponse.rewrite(url, { status: 503 });
    }
    return NextResponse.next(); // local dev without a password
  }

  const cookie = req.cookies.get(SESSION_COOKIE)?.value || "";
  if (cookie && safeEqual(cookie, await sessionToken())) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
