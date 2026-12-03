import "server-only";
import { GoogleGenAI } from "@google/genai";
import { CoverLetter, CvSuggestions, Grade, Job, Settings } from "./types";

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
let client: GoogleGenAI | null = null;

export function geminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY);
}
function ai() {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY not configured");
  return (client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }));
}

async function json<T>(system: string, prompt: string, schema: object, temperature = 0.2): Promise<T> {
  const res = await ai().models.generateContent({
    model: MODEL,
    contents: prompt,
    config: {
      systemInstruction: system,
      responseMimeType: "application/json",
      responseJsonSchema: schema,
      temperature,
    },
  });
  const text = res.text;
  if (!text) throw new Error("Gemini returned an empty response");
  return JSON.parse(text) as T;
}

const jobBlock = (j: Job) =>
  [
    `Title: ${j.title}`,
    `Company: ${j.company}`,
    `Location: ${j.location || "n/a"}`,
    j.contract ? `Contract: ${j.contract}` : "",
    j.salary ? `Salary: ${j.salary}` : "",
    `Source: ${j.source}`,
    `Description:\n${(j.description || "(only the title and card snippet were available)").slice(0, 8000)}`,
  ]
    .filter(Boolean)
    .join("\n");

// ---------------- grading ----------------
const GRADE_SCHEMA = {
  type: "object",
  properties: {
    score: { type: "integer", minimum: 1, maximum: 10, description: "Overall fit 1-10" },
    summary: { type: "string", description: "Two sentences on the fit" },
    strengths: { type: "array", items: { type: "string" }, maxItems: 5 },
    gaps: { type: "array", items: { type: "string" }, maxItems: 5 },
    recommendation: { type: "string", enum: ["apply", "consider", "skip"] },
  },
  required: ["score", "summary", "strengths", "gaps", "recommendation"],
};

export async function gradeJob(job: Job, cvText: string, settings: Settings): Promise<Grade> {
  const r = await json<Omit<Grade, "gradedAt" | "model">>(
    `You are a rigorous career coach grading how well a job posting fits a candidate's CV.
Scoring rubric (integer 1-10):
- 9-10: candidate meets nearly all must-haves; seniority, field and language requirements align.
- 7-8: strong fit with minor gaps that a cover letter can address.
- 5-6: partial fit; notable gaps in experience, skills or seniority.
- 3-4: weak fit; different field or seniority.
- 1-2: irrelevant or clearly ineligible.
Consider: role/field match, required skills, seniority & years of experience, education level, languages,
contract type (internship/alternance/CDI/CDD) vs the candidate's situation, and location.
The candidate is searching for: ${settings.keywords.join(", ")} around ${settings.location || "France"}.
If the description is only a snippet, grade on what is available and mention the uncertainty.
Write the summary, strengths and gaps in English, concise and specific (cite concrete CV items).`,
    `CANDIDATE CV:\n${cvText.slice(0, 15000)}\n\n---\nJOB POSTING:\n${jobBlock(job)}`,
    GRADE_SCHEMA,
  );
  return {
    ...r,
    score: Math.max(1, Math.min(10, Math.round(Number(r.score) || 1))),
    gradedAt: new Date().toISOString(),
    model: MODEL,
  };
}

// ---------------- cover letter ----------------
const LETTER_SCHEMA = {
  type: "object",
  properties: {
    language: { type: "string", description: "ISO code of the letter language, e.g. fr or en" },
    subject: { type: "string", description: "Email subject line for the application" },
    body: { type: "string", description: "Full cover letter / email body, plain text with paragraphs" },
  },
  required: ["language", "subject", "body"],
};

export async function writeCoverLetter(
  job: Job,
  cvText: string,
  settings: Settings,
  opts: { language?: "auto" | "fr" | "en"; tone?: string; extra?: string } = {},
): Promise<CoverLetter> {
  const lang =
    opts.language && opts.language !== "auto"
      ? `Write it in ${opts.language === "fr" ? "French" : "English"}.`
      : "Write it in the language of the job posting (French postings → French, otherwise English).";
  const r = await json<Omit<CoverLetter, "generatedAt">>(
    `You write tailored, honest cover letters that are sent as the body of an application email.
Rules:
- Only use facts present in the CV. Never invent experience, numbers, degrees or skills.
- 250-350 words, 3-4 short paragraphs: hook tied to the company/role, 2 concrete proofs from the CV mapped
  to the posting's requirements, motivation for this company, polite close with availability.
- ${lang}
- Tone: ${opts.tone || "professional, warm and confident"}.
- Start with an appropriate salutation (e.g. "Madame, Monsieur," in French). End with the signature:
${settings.signature}
- Subject line format: "Candidature – <job title>" in French, or "Application – <job title>" in English.`,
    `CV:\n${cvText.slice(0, 15000)}\n\n---\nJOB POSTING:\n${jobBlock(job)}${
      opts.extra ? `\n\n---\nEXTRA INSTRUCTIONS FROM THE CANDIDATE:\n${opts.extra}` : ""
    }`,
    LETTER_SCHEMA,
    0.6,
  );
  return { ...r, generatedAt: new Date().toISOString() };
}

// ---------------- CV suggestions ----------------
const CV_SCHEMA = {
  type: "object",
  properties: {
    suggestions: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        properties: {
          section: { type: "string", description: "CV section, e.g. Summary, Experience – Company X, Skills" },
          change: { type: "string", description: "Concrete rewrite or addition, ready to paste" },
          why: { type: "string", description: "Which requirement of the posting this addresses" },
        },
        required: ["section", "change", "why"],
      },
    },
    keywords: { type: "array", items: { type: "string" }, description: "ATS keywords from the posting missing in the CV" },
  },
  required: ["suggestions", "keywords"],
};

export async function suggestCvUpdates(job: Job, cvText: string): Promise<CvSuggestions> {
  const r = await json<Omit<CvSuggestions, "generatedAt">>(
    `You are an expert CV editor optimising a CV for one specific posting and for ATS screening.
Suggest targeted edits: reorder/rephrase existing bullets to mirror the posting's vocabulary, surface relevant
skills already implied by the CV, and list missing ATS keywords. Never fabricate experience — if something is
missing, phrase the suggestion as "if true, add …". Write suggestions in the language of the CV.`,
    `CV:\n${cvText.slice(0, 15000)}\n\n---\nJOB POSTING:\n${jobBlock(job)}`,
    CV_SCHEMA,
    0.3,
  );
  return { ...r, generatedAt: new Date().toISOString() };
}
