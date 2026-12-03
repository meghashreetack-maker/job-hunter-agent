import "server-only";
import { Redis } from "@upstash/redis";
import { promises as fs } from "node:fs";
import path from "node:path";
import { CvRecord, DEFAULT_SETTINGS, Job, RunLog, Settings } from "./types";

/**
 * Storage: Upstash Redis (Vercel Marketplace) when configured, otherwise a local
 * JSON file for development. Vercel's filesystem is ephemeral, so production
 * deployments must set the Redis env vars.
 */
const redisUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = redisUrl && redisToken ? new Redis({ url: redisUrl, token: redisToken }) : null;

const K = {
  jobs: "jh:jobs",
  settings: "jh:settings",
  cv: "jh:cv",
  runs: "jh:runs",
  gmail: "jh:gmail",
} as const;

// ---------- local file fallback ----------
type FileDb = { jobs: Record<string, Job>; settings?: Settings; cv?: CvRecord; runs: RunLog[] };
const FILE = process.env.VERCEL ? "/tmp/jh-db.json" : path.join(process.cwd(), ".data", "db.json");
let lock: Promise<unknown> = Promise.resolve();

async function readFileDb(): Promise<FileDb> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8"));
  } catch {
    return { jobs: {}, runs: [] };
  }
}
async function mutateFileDb<T>(fn: (db: FileDb) => T): Promise<T> {
  const run = lock.then(async () => {
    const db = await readFileDb();
    const out = fn(db);
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(db));
    return out;
  });
  lock = run.catch(() => undefined);
  return run;
}

export const storageMode = redis ? "redis" : "file";

// ---------- jobs ----------
export async function listJobs(): Promise<Job[]> {
  if (redis) {
    const all = (await redis.hgetall<Record<string, Job>>(K.jobs)) || {};
    return Object.values(all);
  }
  return Object.values((await readFileDb()).jobs);
}

export async function getJob(id: string): Promise<Job | null> {
  if (redis) return (await redis.hget<Job>(K.jobs, id)) ?? null;
  return (await readFileDb()).jobs[id] ?? null;
}

export async function saveJobs(jobs: Job[]): Promise<void> {
  if (!jobs.length) return;
  if (redis) {
    const entries: Record<string, Job> = {};
    for (const j of jobs) entries[j.id] = j;
    await redis.hset(K.jobs, entries);
    return;
  }
  await mutateFileDb((db) => {
    for (const j of jobs) db.jobs[j.id] = j;
  });
}

export async function updateJob(id: string, patch: Partial<Job>): Promise<Job | null> {
  const job = await getJob(id);
  if (!job) return null;
  const next = { ...job, ...patch, id: job.id };
  await saveJobs([next]);
  return next;
}

export async function deleteJobs(ids: string[]): Promise<void> {
  if (!ids.length) return;
  if (redis) {
    await redis.hdel(K.jobs, ...ids);
    return;
  }
  await mutateFileDb((db) => {
    for (const id of ids) delete db.jobs[id];
  });
}

// ---------- settings ----------
export async function getSettings(): Promise<Settings> {
  const s = redis ? await redis.get<Settings>(K.settings) : (await readFileDb()).settings;
  const sources = { ...DEFAULT_SETTINGS.sources };
  for (const k of Object.keys(sources) as (keyof typeof sources)[]) {
    if (typeof s?.sources?.[k] === "boolean") sources[k] = s.sources[k];
  }
  const merged = { ...DEFAULT_SETTINGS, ...(s || {}), sources };
  delete (merged as Record<string, unknown>).ftDepartement; // legacy France Travail setting
  return merged;
}
export async function saveSettings(s: Settings): Promise<void> {
  if (redis) await redis.set(K.settings, s);
  else await mutateFileDb((db) => void (db.settings = s));
}

// ---------- CV ----------
export async function getCv(): Promise<CvRecord | null> {
  if (redis) return (await redis.get<CvRecord>(K.cv)) ?? null;
  return (await readFileDb()).cv ?? null;
}
export async function saveCv(cv: CvRecord): Promise<void> {
  if (redis) await redis.set(K.cv, cv);
  else await mutateFileDb((db) => void (db.cv = cv));
}

// ---------- run log ----------
export async function addRun(run: RunLog): Promise<void> {
  if (redis) {
    await redis.lpush(K.runs, run);
    await redis.ltrim(K.runs, 0, 99);
    return;
  }
  await mutateFileDb((db) => {
    db.runs.unshift(run);
    db.runs = db.runs.slice(0, 100);
  });
}
export async function listRuns(): Promise<RunLog[]> {
  if (redis) return (await redis.lrange<RunLog>(K.runs, 0, 49)) || [];
  return (await readFileDb()).runs.slice(0, 50);
}

// ---------- Gmail connection (refresh token from the in-app "Connect Gmail" flow) ----------
export type GmailLink = { refreshToken: string; email?: string; connectedAt: string };
export async function getGmailLink(): Promise<GmailLink | null> {
  if (redis) return (await redis.get<GmailLink>(K.gmail)) ?? null;
  return ((await readFileDb()) as FileDb & { gmail?: GmailLink }).gmail ?? null;
}
export async function saveGmailLink(link: GmailLink | null): Promise<void> {
  if (redis) {
    if (link) await redis.set(K.gmail, link);
    else await redis.del(K.gmail);
    return;
  }
  await mutateFileDb((db) => {
    (db as FileDb & { gmail?: GmailLink }).gmail = link ?? undefined;
  });
}
