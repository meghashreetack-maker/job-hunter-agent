import { bearer, deriveToken, safeEqual } from "./session";

/**
 * The extension token is EXTENSION_TOKEN if set, otherwise derived from AUTH_SECRET.
 * The logged-in dashboard shows it so it can be copied into the Chrome extension.
 */
export async function extensionToken(): Promise<string | null> {
  if (process.env.EXTENSION_TOKEN) return process.env.EXTENSION_TOKEN;
  if (!process.env.AUTH_SECRET) return null;
  return deriveToken("job-hunter-extension-v1");
}

export async function extensionAuthorized(req: Request) {
  const t = await extensionToken();
  return Boolean(t && safeEqual(bearer(req), t));
}
