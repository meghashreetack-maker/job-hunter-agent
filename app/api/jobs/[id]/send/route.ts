import { getCv, getJob, updateJob } from "@/lib/db";
import { sendGmail } from "@/lib/gmail";
import { fail, guard } from "@/lib/http";
import { logRun } from "@/lib/pipeline";

export const maxDuration = 60;

interface Body {
  approved?: boolean; // must be explicitly true — set only by the confirmation dialog
  to?: string;
  subject?: string;
  body?: string;
  attachCv?: boolean;
  resend?: boolean;
}

/** Human-in-the-loop: nothing is ever emailed without an explicit approval from the dashboard. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const b = (await req.json().catch(() => ({}))) as Body;
  if (b.approved !== true) return fail("Sending requires explicit approval", 403);
  if (!b.to || !b.subject?.trim() || !b.body?.trim()) return fail("Recipient, subject and body are required");
  const to = b.to.trim();
  const subject = b.subject.trim();
  const text = b.body;

  return guard(async () => {
    const job = await getJob(decodeURIComponent(id));
    if (!job) throw new Error("Job not found");
    if (job.sent && !b.resend) throw new Error(`Already sent to ${job.sent.to} on ${job.sent.sentAt}`);

    let attachment;
    if (b.attachCv) {
      const cv = await getCv();
      if (!cv?.fileBase64) throw new Error("Original CV file not stored (too large?) — re-upload it or untick 'attach CV'");
      attachment = { fileName: cv.fileName, mimeType: cv.mimeType, base64: cv.fileBase64 };
    }
    const { id: gmailId } = await sendGmail({ to, subject, body: text, attachment });
    const updated = await updateJob(job.id, {
      status: "applied",
      applicationEmail: to,
      coverLetter: job.coverLetter ? { ...job.coverLetter, subject, body: text } : undefined,
      sent: { to, subject, sentAt: new Date().toISOString(), gmailId, attachedCv: Boolean(attachment) },
    });
    await logRun("manual", job.source, { message: `Application sent for "${job.title}" @ ${job.company}` });
    return { job: updated };
  });
}
