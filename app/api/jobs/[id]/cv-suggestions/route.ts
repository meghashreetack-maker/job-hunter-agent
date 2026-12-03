import { updateJob } from "@/lib/db";
import { suggestCvUpdates } from "@/lib/matcher";
import { guard } from "@/lib/http";
import { jobContext } from "@/lib/jobctx";

export const maxDuration = 60;

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return guard(async () => {
    const { job, cv, settings } = await jobContext(id);
    const cvSuggestions = await suggestCvUpdates(job, cv.text, settings);
    return { job: await updateJob(job.id, { cvSuggestions }) };
  });
}
