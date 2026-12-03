import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, safeEqual, sessionToken } from "./lib/session";

/**
 * The dashboard is public: anyone with the link can open and use it.
 * Cron and extension endpoints check their own bearer tokens in the route handlers.
 * These stay behind the owner login (/login):
 *  - /api/extension-token, so the Chrome extension's ingest token is never handed to visitors;
 *  - /api/jobs/<id>/send, so only the owner can send email from the connected Gmail account;
 *  - /api/gmail/*, so only the owner can connect or disconnect that Gmail account.
 */
const OWNER_ONLY = [/^\/api\/extension-token$/, /^\/api\/jobs\/[^/]+\/send$/, /^\/api\/gmail\//];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!OWNER_ONLY.some((re) => re.test(pathname))) return NextResponse.next();
  if (!process.env.DASHBOARD_PASSWORD && process.env.NODE_ENV !== "production") return NextResponse.next();

  const cookie = req.cookies.get(SESSION_COOKIE)?.value || "";
  if (cookie && safeEqual(cookie, await sessionToken())) return NextResponse.next();
  // the Connect Gmail link is a normal page visit, so send the owner to the login page instead of showing JSON
  if (req.method === "GET" && pathname.startsWith("/api/gmail/")) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.json({ error: "Owner only — sign in at /login first" }, { status: 401 });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
