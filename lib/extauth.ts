import { bearer, safeEqual } from "./session";

export function extensionAuthorized(req: Request) {
  const t = process.env.EXTENSION_TOKEN;
  return Boolean(t && safeEqual(bearer(req), t));
}
