import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, safeEqual, sessionToken } from "./lib/session";

/**
 * The dashboard is public: anyone with the link can open and use it.
 * Cron and extension endpoints check their own bearer tokens in the route handlers.
 * The one thing still behind the owner login is /api/extension-token, so the
 * Chrome extension's ingest token is never handed to visitors.
 */
export async function proxy(req: NextRequest) {
  if (req.nextUrl.pathname !== "/api/extension-token") return NextResponse.next();
  if (!process.env.DASHBOARD_PASSWORD && process.env.NODE_ENV !== "production") return NextResponse.next();

  const cookie = req.cookies.get(SESSION_COOKIE)?.value || "";
  if (cookie && safeEqual(cookie, await sessionToken())) return NextResponse.next();
  return NextResponse.json({ error: "Sign in at /login to see the extension token" }, { status: 401 });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
