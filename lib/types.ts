export type Source = "wttj" | "indeed" | "hellowork" | "meteojob" | "linkedin" | "francetravail";

export const SOURCE_LABELS: Record<Source, string> = {
  wttj: "Welcome to the Jungle",
  indeed: "Indeed",
  hellowork: "HelloWork",
  meteojob: "Meteojob",
  linkedin: "LinkedIn",
  francetravail: "France Travail",
};

export type JobStatus = "new" | "shortlisted" | "applied" | "dismissed";

export interface Grade {
  score: number; // 1-10
  summary: string;
  strengths: string[];
  gaps: string[];
  recommendation: "apply" | "consider" | "skip";
  gradedAt: string;
  model: string; // matcher version
}

export interface CoverLetter {
  subject: string;
  body: string;
  language: string;
  generatedAt: string;
}

export interface CvSuggestion {
  section: string;
  change: string;
  why: string;
}

export interface CvSuggestions {
  suggestions: CvSuggestion[];
  keywords: string[];
  generatedAt: string;
}

export interface SendRecord {
  to: string;
  subject: string;
  sentAt: string;
  gmailId: string;
  attachedCv: boolean;
}

export interface Job {
  id: string; // `${source}:${externalId}`
  source: Source;
  externalId: string;
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
  contract?: string;
  salary?: string;
  postedAt?: string;
  collectedAt: string;
  status: JobStatus;
  grade?: Grade;
  gradeError?: string;
  coverLetter?: CoverLetter;
  cvSuggestions?: CvSuggestions;
  applicationEmail?: string;
  sent?: SendRecord;
}

/** Shape accepted from the Chrome extension / collectors before normalisation. */
export interface RawJob {
  source: Source;
  externalId?: string;
  title: string;
  company?: string;
  location?: string;
  url: string;
  description?: string;
  contract?: string;
  salary?: string;
  postedAt?: string;
}

export interface Settings {
  keywords: string[];
  location: string; // free text for browser sources, e.g. "Paris"
  ftDepartement: string; // France Travail département code, e.g. "75" ("" = all France)
  publishedWithinDays: 1 | 3 | 7 | 14 | 31;
  sources: Record<Source, boolean>;
  scoreThreshold: number; // highlight + auto-shortlist at or above
  maxPerSource: number;
  signature: string;
}

export const DEFAULT_SETTINGS: Settings = {
  keywords: ["talent acquisition", "chargé de recrutement", "employer branding"],
  location: "Paris",
  ftDepartement: "",
  publishedWithinDays: 3,
  sources: {
    wttj: true,
    indeed: true,
    hellowork: true,
    meteojob: true,
    linkedin: true,
    francetravail: true,
  },
  scoreThreshold: 7,
  maxPerSource: 40,
  signature: "Meghashree Tack",
};

export interface CvRecord {
  fileName: string;
  mimeType: string;
  text: string;
  uploadedAt: string;
  /** base64 of the original file, kept only if small enough to attach to emails */
  fileBase64?: string;
}

export interface RunLog {
  id: string;
  at: string;
  trigger: "cron" | "manual" | "extension";
  source: Source | "grading" | "all";
  found: number;
  added: number;
  graded?: number;
  ok: boolean;
  message?: string;
}
