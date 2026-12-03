import { extensionToken } from "@/lib/extauth";
import { guard } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Session-protected (not under /api/extension/): shows the token to paste into the Chrome extension. */
export async function GET() {
  return guard(async () => ({ token: await extensionToken() }));
}
