import "server-only";
import { getCv, getJob, getSettings } from "./db";

export async function jobContext(rawId: string) {
  const id = decodeURIComponent(rawId);
  const [job, cv, settings] = await Promise.all([getJob(id), getCv(), getSettings()]);
  if (!job) throw new Error("Job not found");
  if (!cv) throw new Error("Upload your CV first (PDF or Word)");
  return { job, cv, settings };
}
