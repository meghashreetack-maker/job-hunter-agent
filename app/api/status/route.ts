import { listRuns, storageMode } from "@/lib/db";
import { franceTravailConfigured } from "@/lib/francetravail";
import { gmailConfigured } from "@/lib/gmail";
import { guard } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => ({
    integrations: {
      franceTravail: franceTravailConfigured(),
      gmail: gmailConfigured(),
      extensionToken: Boolean(process.env.EXTENSION_TOKEN || process.env.AUTH_SECRET),
      cron: Boolean(process.env.CRON_SECRET),
      storage: storageMode,
    },
    runs: await listRuns(),
  }));
}
