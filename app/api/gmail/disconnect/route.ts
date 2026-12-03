import { saveGmailLink } from "@/lib/db";
import { guard } from "@/lib/http";

/** Owner-only (see proxy.ts). Forgets the stored Gmail refresh token. */
export async function POST() {
  return guard(async () => {
    await saveGmailLink(null);
    return { ok: true };
  });
}
