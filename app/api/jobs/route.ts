import { listJobs } from "@/lib/db";
import { guard } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => {
    const jobs = await listJobs();
    jobs.sort((a, b) => (b.grade?.score ?? 0) - (a.grade?.score ?? 0) || b.collectedAt.localeCompare(a.collectedAt));
    return { jobs };
  });
}
