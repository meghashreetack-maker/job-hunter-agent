import { updateJob } from "@/lib/db";
import { guard } from "@/lib/http";
import { Job, JobStatus } from "@/lib/types";

const STATUSES: JobStatus[] = ["new", "shortlisted", "applied", "dismissed"];

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as Partial<Job>;
  const patch: Partial<Job> = {};
  if (body.status && STATUSES.includes(body.status)) patch.status = body.status;
  if (typeof body.applicationEmail === "string") patch.applicationEmail = body.applicationEmail.trim();
  if (body.coverLetter && typeof body.coverLetter.body === "string") patch.coverLetter = body.coverLetter;
  return guard(async () => {
    const job = await updateJob(decodeURIComponent(id), patch);
    if (!job) throw new Error("Job not found");
    return { job };
  });
}
