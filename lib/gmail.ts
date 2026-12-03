import "server-only";
import { getGmailLink } from "./db";

/**
 * Sends email through the Gmail API using an OAuth2 refresh token (scope:
 * https://www.googleapis.com/auth/gmail.send). The refresh token comes from the
 * dashboard's "Connect Gmail" button (stored in Redis) or, as a fallback, from
 * the GMAIL_REFRESH_TOKEN env var.
 */
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.send";

/** OAuth client (GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET) is present, so the Connect button can work. */
export function gmailClientConfigured() {
  return Boolean(process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET);
}

async function refreshToken(): Promise<string | null> {
  return (await getGmailLink().catch(() => null))?.refreshToken || process.env.GMAIL_REFRESH_TOKEN || null;
}

export async function gmailConfigured() {
  return gmailClientConfigured() && Boolean(await refreshToken());
}

async function accessToken(): Promise<string> {
  const rt = await refreshToken();
  if (!rt) throw new Error("Gmail is not connected yet — use Connect Gmail on the dashboard");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GMAIL_CLIENT_ID!,
      client_secret: process.env.GMAIL_CLIENT_SECRET!,
      refresh_token: rt,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const t = await res.text();
    if (t.includes("invalid_grant")) throw new Error("Gmail access expired or was revoked — click Connect Gmail again on the dashboard");
    throw new Error(`Gmail OAuth2 refresh failed: ${res.status} ${t}`);
  }
  return ((await res.json()) as { access_token: string }).access_token;
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const wrap76 = (s: string) => s.replace(/.{1,76}/g, "$&\r\n").trimEnd();
const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

export interface OutgoingEmail {
  to: string;
  subject: string;
  body: string;
  attachment?: { fileName: string; mimeType: string; base64: string };
}

export async function sendGmail(mail: OutgoingEmail): Promise<{ id: string }> {
  if (!gmailClientConfigured()) throw new Error("Gmail is not configured (GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET)");
  if (!EMAIL_RE.test(mail.to)) throw new Error(`Invalid recipient address: ${mail.to}`);
  const from = process.env.GMAIL_FROM; // optional "Name <addr>"; Gmail uses the authenticated account otherwise
  const boundary = `jh_${Date.now().toString(36)}`;
  const headers = [
    from ? `From: ${from}` : "",
    `To: ${mail.to}`,
    `Subject: ${encodeHeader(mail.subject.replace(/[\r\n]+/g, " "))}`,
    "MIME-Version: 1.0",
  ].filter(Boolean);

  let mime: string;
  if (mail.attachment) {
    mime = [
      ...headers,
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      wrap76(b64(mail.body)),
      `--${boundary}`,
      `Content-Type: ${mail.attachment.mimeType}; name="${encodeHeader(mail.attachment.fileName)}"`,
      `Content-Disposition: attachment; filename="${encodeHeader(mail.attachment.fileName)}"`,
      "Content-Transfer-Encoding: base64",
      "",
      wrap76(mail.attachment.base64),
      `--${boundary}--`,
    ].join("\r\n");
  } else {
    mime = [...headers, 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", wrap76(b64(mail.body))].join(
      "\r\n",
    );
  }

  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: Buffer.from(mime).toString("base64url") }),
  });
  if (!res.ok) throw new Error(`Gmail send failed: ${res.status} ${await res.text()}`);
  return { id: ((await res.json()) as { id: string }).id };
}
