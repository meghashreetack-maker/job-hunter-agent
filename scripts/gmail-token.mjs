// One-time helper: obtains a Gmail refresh token (scope gmail.send) for GMAIL_REFRESH_TOKEN.
// 1. In Google Cloud Console: enable the Gmail API, create an OAuth client of type "Desktop app".
// 2. GMAIL_CLIENT_ID=... GMAIL_CLIENT_SECRET=... node scripts/gmail-token.mjs
// 3. Open the printed URL, approve, and copy the refresh token it prints into your env vars.
import http from "node:http";

const { GMAIL_CLIENT_ID: id, GMAIL_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) {
  console.error("Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET first.");
  process.exit(1);
}
const PORT = 53682;
const redirect = `http://127.0.0.1:${PORT}/callback`;
const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
auth.search = new URLSearchParams({
  client_id: id,
  redirect_uri: redirect,
  response_type: "code",
  scope: "https://www.googleapis.com/auth/gmail.send",
  access_type: "offline",
  prompt: "consent",
}).toString();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, redirect);
  const code = url.searchParams.get("code");
  if (!code) return res.end("Waiting for Google…");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: "authorization_code" }),
  });
  const data = await r.json();
  res.end(data.refresh_token ? "Done — return to your terminal." : "No refresh token returned; see terminal.");
  console.log(data.refresh_token ? `\nGMAIL_REFRESH_TOKEN=${data.refresh_token}\n` : data);
  server.close();
});
server.listen(PORT, "127.0.0.1", () => console.log(`Open this URL in your browser:\n\n${auth}\n`));
