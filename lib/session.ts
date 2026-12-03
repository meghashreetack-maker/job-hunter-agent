// Edge-safe helpers shared by proxy.ts and route handlers (Web Crypto only).
export const SESSION_COOKIE = "jh_session";

export async function sessionToken(): Promise<string> {
  return deriveToken("job-hunter-session-v1");
}

/** HMAC of a fixed label with AUTH_SECRET, so extra secrets don't have to be created by hand. */
export async function deriveToken(label: string): Promise<string> {
  const secret = process.env.AUTH_SECRET || process.env.DASHBOARD_PASSWORD || "dev-secret";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(label));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function bearer(req: Request): string {
  const h = req.headers.get("authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}
