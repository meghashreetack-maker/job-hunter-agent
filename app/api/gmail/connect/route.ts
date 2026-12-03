import { NextResponse } from "next/server";
import { GMAIL_SCOPE, gmailClientConfigured } from "@/lib/gmail";

export const dynamic = "force-dynamic";
const STATE_COOKIE = "jh_gmail_state";

/** Owner-only (see proxy.ts). Sends the owner to Google's consent screen for gmail.send. */
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  if (!gmailClientConfigured()) return NextResponse.redirect(new URL("/?gmail=missing-client", origin));
  const state = crypto.randomUUID();
  const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  auth.search = new URLSearchParams({
    client_id: process.env.GMAIL_CLIENT_ID!,
    redirect_uri: `${origin}/api/gmail/callback`,
    response_type: "code",
    scope: `${GMAIL_SCOPE} email`,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  }).toString();
  const res = NextResponse.redirect(auth);
  res.cookies.set(STATE_COOKIE, state, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/gmail", maxAge: 600 });
  return res;
}
