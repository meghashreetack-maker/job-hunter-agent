import { Job, RawJob, Source } from "./types";

const clean = (s?: string, max = 20000) =>
  (s || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

const ID_PATTERNS: Partial<Record<Source, RegExp[]>> = {
  indeed: [/[?&]jk=([a-f0-9]+)/i, /[?&]vjk=([a-f0-9]+)/i],
  linkedin: [/\/jobs\/view\/(?:[^/]*-)?(\d{6,})/, /currentJobId=(\d+)/],
  hellowork: [/\/emplois\/(\d+)\.html/],
  meteojob: [/-(\d{5,})(?:\.html)?(?:[?#]|$)/],
  wttj: [/\/companies\/([^/]+\/jobs\/[^/?#]+)/],
};

export function externalIdFor(source: Source, url: string, fallback: string): string {
  for (const re of ID_PATTERNS[source] || []) {
    const m = url.match(re);
    if (m) return m[1];
  }
  return hash(url || fallback);
}

export function canonicalUrl(source: Source, url: string, externalId: string): string {
  if (source === "indeed" && /^[a-f0-9]+$/i.test(externalId)) return `https://fr.indeed.com/viewjob?jk=${externalId}`;
  if (source === "linkedin" && /^\d+$/.test(externalId)) return `https://www.linkedin.com/jobs/view/${externalId}/`;
  try {
    const u = new URL(url);
    if (source !== "indeed") u.search = "";
    u.hash = "";
    return u.toString();
  } catch {
    return url;
  }
}

/** Key used to spot the same offer reposted on several boards. */
export const dedupeKey = (j: { title: string; company: string }) =>
  `${j.title}|${j.company}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\(?[hf]\s*\/\s*[hf]\)?/g, "")
    .replace(/[^a-z0-9|]+/g, "");

export function normalize(raw: RawJob, now = new Date().toISOString()): Job | null {
  const title = clean(raw.title, 300);
  if (!title || !raw.url) return null;
  const externalId = clean(raw.externalId, 200) || externalIdFor(raw.source, raw.url, title);
  return {
    id: `${raw.source}:${externalId}`,
    source: raw.source,
    externalId,
    title,
    company: clean(raw.company, 200) || "—",
    location: clean(raw.location, 200),
    url: canonicalUrl(raw.source, raw.url, externalId),
    description: clean(raw.description),
    contract: clean(raw.contract, 100) || undefined,
    salary: clean(raw.salary, 200) || undefined,
    postedAt: raw.postedAt || undefined,
    collectedAt: now,
    status: "new",
  };
}
