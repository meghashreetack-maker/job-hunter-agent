import "server-only";
import { addRun, deleteJobs, getCv, getSettings, listJobs, saveJobs, updateJob } from "./db";
import { searchFranceTravail, franceTravailConfigured } from "./francetravail";
import { gradeJob, geminiConfigured } from "./gemini";
import { dedupeKey, normalize } from "./normalize";
import { Job, RawJob, RunLog, Source } from "./types";

const runId = () => Math.random().toString(36).slice(2, 10);

/** Upsert raw listings; returns how many were genuinely new (also deduped across boards). */
export async function ingest(raw: RawJob[]): Promise<{ found: number; added: number }> {
  const existing = await listJobs();
  const byId = new Map(existing.map((j) => [j.id, j]));
  const keys = new Set(existing.map(dedupeKey));
  const now = new Date().toISOString();
  const toSave: Job[] = [];
  let added = 0;

  for (const r of raw) {
    const j = normalize(r, now);
    if (!j) continue;
    const prev = byId.get(j.id);
    if (prev) {
      // refresh description if we now have a longer one, keep user state
      if (j.description.length > prev.description.length) toSave.push({ ...prev, description: j.description });
      continue;
    }
    const k = dedupeKey(j);
    if (keys.has(k)) continue;
    keys.add(k);
    byId.set(j.id, j);
    toSave.push(j);
    added++;
  }
  await saveJobs(toSave);
  return { found: raw.length, added };
}

/** Grade ungraded jobs with Gemini, newest first. */
export async function gradePending(limit = 20, concurrency = 3): Promise<{ graded: number; errors: number; remaining: number }> {
  if (!geminiConfigured()) return { graded: 0, errors: 0, remaining: 0 };
  const cv = await getCv();
  if (!cv) return { graded: 0, errors: 0, remaining: 0 };
  const settings = await getSettings();
  const pending = (await listJobs())
    .filter((j) => !j.grade && j.status !== "dismissed")
    .sort((a, b) => b.collectedAt.localeCompare(a.collectedAt));
  const batch = pending.slice(0, limit);
  let graded = 0;
  let errors = 0;

  for (let i = 0; i < batch.length; i += concurrency) {
    await Promise.all(
      batch.slice(i, i + concurrency).map(async (job) => {
        try {
          const grade = await gradeJob(job, cv.text, settings);
          await updateJob(job.id, {
            grade,
            gradeError: undefined,
            status: job.status === "new" && grade.score >= settings.scoreThreshold ? "shortlisted" : job.status,
          });
          graded++;
        } catch (e) {
          errors++;
          await updateJob(job.id, { gradeError: (e as Error).message.slice(0, 300) });
        }
      }),
    );
  }
  return { graded, errors, remaining: pending.length - graded };
}

/** Drop stale, low-value listings so storage stays small. */
export async function prune(days = 45) {
  const cutoff = Date.now() - days * 86400_000;
  const stale = (await listJobs()).filter(
    (j) => !j.sent && Date.parse(j.collectedAt) < cutoff && (j.status === "dismissed" || (j.grade?.score ?? 0) < 6),
  );
  await deleteJobs(stale.map((j) => j.id));
  return stale.length;
}

export async function runFranceTravail(trigger: RunLog["trigger"]) {
  const settings = await getSettings();
  const log: RunLog = { id: runId(), at: new Date().toISOString(), trigger, source: "francetravail", found: 0, added: 0, ok: true };
  if (!settings.sources.francetravail) {
    log.message = "Disabled in settings";
  } else if (!franceTravailConfigured()) {
    log.ok = false;
    log.message = "FT_CLIENT_ID / FT_CLIENT_SECRET missing";
  } else {
    try {
      Object.assign(log, await ingest(await searchFranceTravail(settings)));
    } catch (e) {
      log.ok = false;
      log.message = (e as Error).message.slice(0, 500);
    }
  }
  await addRun(log);
  return log;
}

export async function logRun(trigger: RunLog["trigger"], source: Source | "grading" | "all", data: Partial<RunLog>) {
  const log: RunLog = { id: runId(), at: new Date().toISOString(), trigger, source, found: 0, added: 0, ok: true, ...data };
  await addRun(log);
  return log;
}
