import "server-only";

/**
 * Sends email through the Gmail API using an OAuth2 refresh token (scope:
 * https://www.googleapis.com/auth/gmail.send). See README for how to obtain one.
 */
export function gmailConfigured() {
  return Boolean(process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN);
}

async function accessToken(): Promise<string> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GMAIL_CLIENT_ID!,
      client_secret: process.env.GMAIL_CLIENT_SECRET!,
      refresh_token: process.env.GMAIL_REFRESH_TOKEN!,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Gmail OAuth2 refresh failed: ${res.status} ${await res.text()}`);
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
  if (!gmailConfigured()) throw new Error("Gmail is not configured (GMAIL_CLIENT_ID / SECRET / REFRESH_TOKEN)");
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
