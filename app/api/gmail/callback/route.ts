import { NextRequest, NextResponse } from "next/server";
import { saveGmailLink } from "@/lib/db";
import { GMAIL_SCOPE } from "@/lib/gmail";
import { safeEqual } from "@/lib/session";

export const dynamic = "force-dynamic";
const STATE_COOKIE = "jh_gmail_state";

/** Owner-only (see proxy.ts). Google redirects here; we swap the code for a refresh token and store it. */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const back = (result: string) => {
    const res = NextResponse.redirect(new URL(`/?gmail=${encodeURIComponent(result)}`, url.origin));
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/gmail" });
    return res;
  };
  if (url.searchParams.get("error")) return back(url.searchParams.get("error") || "denied");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") || "";
  const expected = req.cookies.get(STATE_COOKIE)?.value || "";
  if (!code || !expected || !safeEqual(state, expected)) return back("bad-state");

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GMAIL_CLIENT_ID!,
      client_secret: process.env.GMAIL_CLIENT_SECRET!,
      redirect_uri: `${url.origin}/api/gmail/callback`,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });
  const data = (await r.json().catch(() => ({}))) as { refresh_token?: string; id_token?: string; scope?: string; error?: string };
  if (!r.ok || !data.refresh_token) {
    console.error("Gmail token exchange failed", r.status, data.error);
    return back(data.error || "no-refresh-token");
  }
  if (!data.scope?.includes(GMAIL_SCOPE)) return back("send-permission-not-granted");

  let email: string | undefined;
  try {
    const payload = JSON.parse(Buffer.from((data.id_token || "").split(".")[1] || "", "base64url").toString("utf8"));
    email = typeof payload.email === "string" ? payload.email : undefined;
  } catch {}

  await saveGmailLink({ refreshToken: data.refresh_token, email, connectedAt: new Date().toISOString() });
  return back("connected");
}
