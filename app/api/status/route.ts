import { listRuns, storageMode } from "@/lib/db";
import { gmailConfigured } from "@/lib/gmail";
import { guard } from "@/lib/http";
import { SOURCE_LABELS } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => ({
    integrations: {
      gmail: gmailConfigured(),
      extensionToken: Boolean(process.env.EXTENSION_TOKEN || process.env.AUTH_SECRET),
      cron: Boolean(process.env.CRON_SECRET),
      storage: storageMode,
    },
    // hide log entries from sources that no longer exist (e.g. the removed France Travail API)
    runs: (await listRuns()).filter((r) => r.source === "grading" || r.source === "all" || r.source in SOURCE_LABELS),
  }));
}
