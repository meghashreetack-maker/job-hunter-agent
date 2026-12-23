import { getSettings } from "@/lib/db";
import { extensionAuthorized } from "@/lib/extauth";
import { fail, guard } from "@/lib/http";
import { logRun } from "@/lib/pipeline";

export const dynamic = "force-dynamic";

/** The Chrome extension reads search keywords/location from here so the dashboard is the single source of truth. */
export async function GET(req: Request) {
  if (!(await extensionAuthorized(req))) return fail("Unauthorized", 401);
  return guard(async () => {
    const s = await getSettings();
    // the extension passes ?start=<version> when a collection begins, so the dashboard shows it is alive
    const start = new URL(req.url).searchParams.get("start");
    if (start) await logRun("extension", "all", { message: `Collection started (extension v${start.slice(0, 12)})` });
    return { keywords: s.keywords, location: s.location, publishedWithinDays: s.publishedWithinDays, sources: s.sources, maxPerSource: s.maxPerSource };
  });
}
