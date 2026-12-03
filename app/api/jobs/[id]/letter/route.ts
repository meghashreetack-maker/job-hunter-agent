import { updateJob } from "@/lib/db";
import { writeCoverLetter } from "@/lib/matcher";
import { guard } from "@/lib/http";
import { jobContext } from "@/lib/jobctx";

export const maxDuration = 60;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const opts = (await req.json().catch(() => ({}))) as { language?: "auto" | "fr" | "en"; tone?: string; extra?: string };
  return guard(async () => {
    const { job, cv, settings } = await jobContext(id);
    const coverLetter = await writeCoverLetter(job, cv.text, settings, opts);
    return { job: await updateJob(job.id, { coverLetter }) };
  });
}
