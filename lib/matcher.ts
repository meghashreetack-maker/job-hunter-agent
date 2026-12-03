import "server-only";
import { CoverLetter, CvSuggestion, CvSuggestions, Grade, Job, Settings } from "./types";

/**
 * Rule-based CV ↔ job matcher. No AI, no external API: everything is computed
 * from the text of the CV and the posting, so results are instant, free and
 * explainable. Tune the SKILLS lexicon below to your field.
 */
export const MATCHER_VERSION = "keyword-matcher-v1";

// ---------------------------------------------------------------- text utils
export const norm = (s: string) =>
  (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’`]/g, "'");

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const phraseRe = (p: string) => new RegExp(`(^|[^a-z0-9])${escape(norm(p))}(?=$|[^a-z0-9])`);

const STOP = new Set(
  (
    "a au aux avec ce ces cette dans de des du elle en et etre il ils je la le les leur lui mais me meme mes moi mon ne nos notre nous on ou par pas pour qu que qui sa se ses son sur ta te tes toi ton tu un une vos votre vous c d j l m n s t y ete etes sont est sera seront avoir ai as avons avez ont plus tres tout tous toute toutes chez afin ainsi aussi autre autres comme dont donc entre faire fait hors leurs lors notamment peu peut sans selon sous tant vers via h/f f/h hf fh cdi cdd stage poste offre mission missions profil entreprise societe equipe equipes votre vos nos notre candidat candidate recherchons rejoindre rejoignez sein cadre charge chargee charges participer participerez contribuer contribuerez assurer assurerez serez aurez etes savez maitrise maitriser souhaitez accompagner accompagnerez gerer gererez realiser mettre place bonne bonnes forte fort idealement egalement ensemble nouveau nouvelle nouveaux " +
    "the and for with you your our we are is be will to of in on at by an as or from that this these those it its have has had not but they their them who what which when where while into about over under more most such than then there here also can may must should would could all any each other some only own same so too very just job role position team company work working looking join us apply candidate experience years year ans annee annees"
  ).split(/\s+/),
);

const tokens = (s: string) => norm(s).split(/[^a-z0-9+#]+/).filter((t) => t.length >= 4 && !STOP.has(t) && !/^\d+$/.test(t));
const stem = (t: string) => t.slice(0, 6);

// ---------------------------------------------------------------- skills
// [label, patterns...]. Patterns are matched accent- and case-insensitively on word boundaries.
const SKILLS: [string, ...string[]][] = [
  ["Recruitment", "recrutement", "recruitment", "recruiting", "recruiter", "recruteur", "recruteuse", "charge de recrutement", "chargee de recrutement"],
  ["Talent acquisition", "talent acquisition", "acquisition de talents", "acquisition des talents"],
  ["Sourcing", "sourcing", "sourcer", "chasse de tetes", "headhunting", "approche directe", "chasse"],
  ["Interviewing", "entretiens", "entretien", "interviews", "interviewing", "interview", "pre-qualification", "prequalification"],
  ["Employer branding", "employer branding", "marque employeur", "employer brand"],
  ["Onboarding", "onboarding", "integration des nouveaux", "integration des collaborateurs"],
  ["ATS / HRIS", "ats", "sirh", "hris", "workday", "taleo", "successfactors", "greenhouse", "smartrecruiters", "teamtailor", "flatchr", "werecruit", "beetween", "jobaffinity", "cornerstone"],
  ["LinkedIn Recruiter", "linkedin recruiter", "linkedin talent"],
  ["Job boards", "job boards", "jobboards", "multidiffusion", "annonces"],
  ["Payroll", "paie", "payroll"],
  ["Training & development", "formation", "training", "learning and development", "learning & development", "l&d", "plan de developpement des competences"],
  ["HR administration", "administration du personnel", "gestion administrative du personnel", "contrats de travail", "adp", "dpae"],
  ["Employment law", "droit social", "droit du travail", "employment law", "labour law", "labor law"],
  ["Talent management", "gestion des talents", "talent management", "gpec", "people review", "gestion des carrieres", "mobilite interne"],
  ["HR business partner", "hrbp", "hr business partner", "rrh", "responsable ressources humaines"],
  ["Human resources", "ressources humaines", "human resources", " rh ", "hr generalist"],
  ["Diversity & inclusion", "diversite", "diversity", "inclusion", "equite"],
  ["Campus / school relations", "relations ecoles", "relation ecoles", "campus management", "school relations", "forums etudiants", "salons"],
  ["Social media", "reseaux sociaux", "social media", "instagram", "tiktok", "community management", "community manager"],
  ["Content creation", "creation de contenu", "content creation", "copywriting", "storytelling"],
  ["Communication", "communication interne", "communication externe", "communication"],
  ["Marketing", "marketing digital", "digital marketing", "marketing"],
  ["Market research", "etude de marche", "market research", "veille", "benchmark"],
  ["Consumer behaviour", "comportement du consommateur", "consumer behaviour", "consumer behavior", "consumer insights"],
  ["Event management", "evenementiel", "event management", "evenements", "events"],
  ["Project management", "gestion de projet", "gestion de projets", "project management", "chef de projet", "conduite de projet", "coordination de projets"],
  ["Data & reporting", "reporting", "kpi", "kpis", "tableaux de bord", "tableau de bord", "dashboards", "analyse de donnees", "data analysis", "indicateurs"],
  ["Excel", "excel"],
  ["PowerPoint", "powerpoint"],
  ["Microsoft Office", "pack office", "microsoft office", "ms office", "office 365", "suite office"],
  ["Google Workspace", "google workspace", "google sheets", "gsuite"],
  ["Canva", "canva"],
  ["Power BI", "power bi", "powerbi"],
  ["SQL", "sql"],
  ["Python", "python"],
  ["CRM", "crm", "salesforce", "hubspot"],
  ["Customer relations", "relation client", "relations clients", "service client", "customer service", "customer relationship", "experience client"],
  ["Sales / business development", "business development", "developpement commercial", "prospection", "vente", "sales"],
  ["Negotiation", "negociation", "negotiation"],
  ["International trade", "commerce international", "international trade", "incoterms", "import export", "import-export"],
  ["Supply chain", "supply chain", "logistique", "logistics", "approvisionnement", "achats", "procurement"],
  ["Finance & accounting", "comptabilite", "accounting", "controle de gestion", "finance"],
  ["Stakeholder management", "stakeholder", "parties prenantes", "managers operationnels", "hiring managers"],
  ["English", "anglais", "english", "bilingue anglais", "toeic", "toefl", "ielts"],
  ["French", "francais", "french"],
  ["Spanish", "espagnol", "spanish"],
  ["German", "allemand", "german"],
  ["Italian", "italien", "italian"],
  ["Hindi", "hindi"],
  ["Mandarin", "mandarin", "chinois", "chinese"],
];
const SKILL_RES = SKILLS.map(([label, ...pats]) => ({ label, res: pats.map(phraseRe) }));

const IMPLIES: Record<string, string[]> = {
  Excel: ["Microsoft Office"],
  PowerPoint: ["Microsoft Office"],
  "LinkedIn Recruiter": ["Sourcing"],
  "Talent acquisition": ["Recruitment"],
  "HR business partner": ["Human resources"],
};

function skillsIn(text: string): Set<string> {
  const t = ` ${norm(text)} `;
  const found = new Set(SKILL_RES.filter((s) => s.res.some((r) => r.test(t))).map((s) => s.label));
  for (const f of [...found]) for (const i of IMPLIES[f] || []) found.add(i);
  return found;
}

const FR_LABELS: Record<string, string> = {
  Recruitment: "recrutement", "Talent acquisition": "acquisition de talents", Sourcing: "sourcing", Interviewing: "conduite d'entretiens",
  "Employer branding": "marque employeur", Onboarding: "onboarding", "ATS / HRIS": "outils ATS/SIRH", "LinkedIn Recruiter": "LinkedIn Recruiter",
  "Job boards": "diffusion d'annonces", Payroll: "paie", "Training & development": "formation", "HR administration": "administration du personnel",
  "Employment law": "droit social", "Talent management": "gestion des talents", "HR business partner": "rôle de HRBP", "Human resources": "ressources humaines",
  "Diversity & inclusion": "diversité et inclusion", "Campus / school relations": "relations écoles", "Social media": "réseaux sociaux",
  "Content creation": "création de contenu", Communication: "communication", Marketing: "marketing", "Market research": "veille et études de marché",
  "Consumer behaviour": "comportement du consommateur", "Event management": "événementiel", "Project management": "gestion de projet",
  "Data & reporting": "reporting et KPI", "Customer relations": "relation client", "Sales / business development": "développement commercial",
  Negotiation: "négociation", "International trade": "commerce international", "Supply chain": "supply chain", "Finance & accounting": "finance et comptabilité",
  "Stakeholder management": "coordination avec les managers",
};
const label = (s: string, lang: "fr" | "en") => (lang === "fr" ? FR_LABELS[s] || s : s.toLowerCase());

/** "Stage - Chargé(e) de recrutement (H/F)" -> "Chargé(e) de recrutement" */
export function cleanTitle(t: string): string {
  return t
    .replace(/\(\s*[hfmw]\s*\/\s*[hfmw]\s*\)/gi, "")
    .replace(/(^|\s)(h\/f|f\/h|m\/f|f\/m|m\/w)(?=\s|$)/gi, " ")
    .replace(/^\s*(stage|stagiaire|alternance|internship|intern|cdi|cdd)\s*[-–:|]\s*/i, "")
    .replace(/\s*[-–:|]\s*(stage|alternance|internship|cdi|cdd)\s*$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
const skillRes = (label: string) => SKILL_RES.find((s) => s.label === label)?.res || [];

// ---------------------------------------------------------------- signals
const JUNIOR_RE = /\b(stage|stagiaire|intern|internship|alternance|alternant|apprenti|apprentissage|etudiant|etudiante|student|master|bachelor|licence|msc|mba|graduate|junior|jeune diplome)\b/;
const SENIOR_TITLE_RE = /\b(senior|sr\.?|head of|director|directeur|directrice|lead|manager|responsable|vp|chief)\b/;
const ENTRY_JOB_RE = /\b(stage|stagiaire|intern|internship|alternance|alternant|apprenti|apprentissage|junior|graduate|v\.?i\.?e|jeune diplome|debutant)\b/;

function requiredYears(text: string): number {
  const t = norm(text);
  const res = [
    /(\d{1,2})\s*\+?\s*(?:a|-)?\s*\d{0,2}\s*(?:ans|annees|years?|yrs)\s+(?:d'|de |of )?(?:experience|exp)/g,
    /(?:minimum|au moins|at least|min\.?)\s+(\d{1,2})\s*(?:ans|annees|years?)/g,
    /experience\s+(?:de|d'au moins|of|of at least|minimum)?\s*(\d{1,2})\s*(?:ans|annees|years?)/g,
  ];
  let max = 0;
  for (const re of res) for (const m of t.matchAll(re)) max = Math.max(max, Number(m[1]) || 0);
  return max > 25 ? 0 : max;
}

export function detectLanguage(text: string): "fr" | "en" {
  const t = ` ${norm(text)} `;
  const count = (words: string[]) => words.reduce((n, w) => n + (t.split(` ${w} `).length - 1), 0);
  const fr = count(["le", "la", "les", "des", "et", "vous", "nous", "pour", "une", "avec", "dans", "votre"]);
  const en = count(["the", "and", "you", "we", "for", "with", "our", "will", "your", "are"]);
  return en > fr ? "en" : "fr";
}

// ---------------------------------------------------------------- analysis
interface Analysis {
  jobSkills: string[];
  matched: string[];
  missing: string[];
  termOverlap: number;
  missingTerms: string[];
  titleMatch: number;
  locationMatch: number | null;
  reqYears: number;
  junior: boolean;
  entryJob: boolean;
  seniorTitle: boolean;
  thin: boolean;
}

function analyse(job: Job, cvText: string, settings: Settings): Analysis {
  const jobText = `${job.title}\n${job.title}\n${job.contract || ""}\n${job.description}`;
  const cvSkills = skillsIn(cvText);
  const jobSkills = [...skillsIn(jobText)];
  const matched = jobSkills.filter((s) => cvSkills.has(s));
  const missing = jobSkills.filter((s) => !cvSkills.has(s));

  // significant posting terms, title weighted ×3
  const freq = new Map<string, number>();
  for (const t of tokens(job.description)) freq.set(t, (freq.get(t) || 0) + 1);
  for (const t of tokens(job.title)) freq.set(t, (freq.get(t) || 0) + 3);
  const top = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([t]) => t);
  const cvStems = new Set(tokens(cvText).map(stem));
  const hits = top.filter((t) => cvStems.has(stem(t)));
  const termOverlap = top.length ? hits.length / top.length : 0;
  const missingTerms = top.filter((t) => !cvStems.has(stem(t)) && (freq.get(t) || 0) >= 2).slice(0, 6);

  // title vs the keywords you search for
  const title = norm(job.title);
  let titleMatch = 0;
  for (const kw of settings.keywords) {
    const kwTokens = norm(kw).split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
    if (!kwTokens.length) continue;
    const frac = kwTokens.filter((w) => title.includes(stem(w))).length / kwTokens.length;
    titleMatch = Math.max(titleMatch, frac);
  }

  const loc = norm(settings.location).trim();
  const jobLoc = norm(job.location);
  const locationMatch = !loc || !jobLoc ? null : jobLoc.includes(loc) || /teletravail|remote|full remote/.test(jobLoc) ? 1 : 0;

  return {
    jobSkills,
    matched,
    missing,
    termOverlap,
    missingTerms,
    titleMatch,
    locationMatch,
    reqYears: requiredYears(job.description),
    junior: JUNIOR_RE.test(norm(cvText)),
    entryJob: ENTRY_JOB_RE.test(norm(`${job.title} ${job.contract || ""}`)),
    seniorTitle: SENIOR_TITLE_RE.test(title),
    thin: job.description.length < 400,
  };
}

// ---------------------------------------------------------------- grading
export async function gradeJob(job: Job, cvText: string, settings: Settings): Promise<Grade> {
  const a = analyse(job, cvText, settings);
  const skillCov = a.jobSkills.length ? a.matched.length / a.jobSkills.length : null;

  // weights: skills 45%, posting vocabulary 25%, title 20%, location 10%
  let base: number;
  if (skillCov === null) base = 0.6 * a.termOverlap + 0.3 * a.titleMatch + 0.1 * (a.locationMatch ?? 0.5);
  else base = 0.45 * skillCov + 0.25 * a.termOverlap + 0.2 * a.titleMatch + 0.1 * (a.locationMatch ?? 0.5);

  let adj = 0;
  const gaps: string[] = [];
  const strengths: string[] = [];

  if (a.junior && a.reqYears >= 5) { adj -= 2.5; gaps.push(`Asks for ${a.reqYears}+ years of experience — your CV reads as early-career`); }
  else if (a.junior && a.reqYears >= 3) { adj -= 1.5; gaps.push(`Asks for ${a.reqYears} years of experience`); }
  else if (a.reqYears >= 2) gaps.push(`Asks for ${a.reqYears}+ years of experience — check yours matches`);
  if (a.junior && a.seniorTitle && !a.entryJob) { adj -= 1; gaps.push("Senior / management-level title"); }
  if (a.junior && a.entryJob) { adj += 0.5; strengths.push("Entry-level / internship / alternance role fits your profile"); }

  if (a.matched.length) strengths.unshift(`Matching skills: ${a.matched.slice(0, 6).join(", ")}`);
  if (a.titleMatch >= 0.99) strengths.push("Job title matches what you're searching for");
  if (a.locationMatch === 1) strengths.push(`Location fits (${job.location})`);
  if (a.termOverlap >= 0.45) strengths.push(`Your CV uses much of the posting's vocabulary (${Math.round(a.termOverlap * 100)}%)`);
  if (a.missing.length) gaps.unshift(`Not found in your CV: ${a.missing.slice(0, 6).join(", ")}`);
  if (a.locationMatch === 0) gaps.push(`Location (${job.location}) differs from ${settings.location}`);
  if (a.titleMatch < 0.5) gaps.push("Title is outside your search keywords");
  if (a.thin) gaps.push("Only a short snippet was captured — open the posting to confirm");

  const score = Math.max(1, Math.min(10, Math.round(1 + 9 * base + adj)));
  const recommendation = score >= settings.scoreThreshold ? "apply" : score >= 5 ? "consider" : "skip";
  const covTxt = skillCov === null ? "no listed skills to compare" : `${a.matched.length}/${a.jobSkills.length} requested skills found in your CV`;
  const summary =
    `${score >= 8 ? "Strong" : score >= 6 ? "Good" : score >= 4 ? "Partial" : "Weak"} match: ${covTxt}, ` +
    `${Math.round(a.termOverlap * 100)}% keyword overlap${a.titleMatch >= 0.99 ? ", title on target" : ""}.` +
    (a.thin ? " Based on a short snippet." : "");

  return {
    score,
    summary,
    strengths: strengths.slice(0, 5),
    gaps: gaps.slice(0, 5),
    recommendation,
    gradedAt: new Date().toISOString(),
    model: MATCHER_VERSION,
  };
}

// ---------------------------------------------------------------- cover letter
function cvEvidence(cvText: string, skills: string[], max = 2): string[] {
  const lines = cvText
    .split(/\n|(?<=[.;])\s+|•|▪|●|–\s/)
    .map((l) => l.replace(/\s+/g, " ").replace(/^[-*•·\s]+/, "").trim())
    .filter((l) => l.length >= 35 && l.length <= 220 && !/@|https?:|\+33|\d{2} \d{2} \d{2}/.test(l));
  const scored = lines
    .map((l) => {
      const n = norm(l);
      const hit = skills.filter((s) => skillRes(s).some((r) => r.test(` ${n} `)));
      return { l, hit, score: hit.length * 2 + (/\d/.test(l) ? 1 : 0) };
    })
    .filter((x) => x.hit.length)
    .sort((a, b) => b.score - a.score);
  const out: string[] = [];
  const used = new Set<string>();
  for (const x of scored) {
    if (out.length >= max) break;
    if (x.hit.every((h) => used.has(h))) continue;
    x.hit.forEach((h) => used.add(h));
    out.push(x.l.replace(/[.;,]+$/, ""));
  }
  return out;
}

const list = (items: string[], and: string) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`;

export async function writeCoverLetter(
  job: Job,
  cvText: string,
  settings: Settings,
  opts: { language?: "auto" | "fr" | "en"; tone?: string; extra?: string } = {},
): Promise<CoverLetter> {
  const a = analyse(job, cvText, settings);
  const lang = opts.language && opts.language !== "auto" ? opts.language : detectLanguage(`${job.title} ${job.description}`);
  const company = job.company && job.company !== "—" ? job.company : lang === "fr" ? "votre entreprise" : "your company";
  const skills = a.matched.filter((s) => !["English", "French", "Spanish", "German", "Italian", "Hindi", "Mandarin", "Microsoft Office", "Excel", "PowerPoint"].includes(s)).slice(0, 3);
  const title = cleanTitle(job.title) || job.title;
  const proof = cvEvidence(cvText, a.matched);
  const extra = opts.extra?.trim();

  let subject: string;
  let body: string;
  if (lang === "fr") {
    subject = `Candidature – ${title}`;
    body = [
      "Madame, Monsieur,",
      `Votre offre de ${title} chez ${company} a retenu toute mon attention${skills.length ? `, car elle rejoint directement mon expérience en ${list(skills.map((s) => label(s, "fr")), "et")}` : ""}.`,
      proof.length
        ? `Au cours de mon parcours, j'ai notamment :\n${proof.map((p) => `– ${p}`).join("\n")}\nCes expériences m'ont permis de développer une approche rigoureuse et orientée résultats, que je souhaite mettre au service de vos équipes.`
        : `Mon parcours m'a permis de développer des compétences directement mobilisables sur ce poste, que je souhaite mettre au service de vos équipes.`,
      extra || `[Ajoutez ici 1–2 phrases sur ce qui vous attire précisément chez ${company} : un projet, une valeur, un produit.]`,
      `Je souhaiterais vivement échanger avec vous afin de vous présenter plus en détail ma motivation. Je me tiens à votre disposition pour un entretien.`,
      "Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.",
      settings.signature,
    ].join("\n\n");
  } else {
    subject = `Application – ${title}`;
    body = [
      "Dear Hiring Team,",
      `I am writing to apply for the ${title} position at ${company}${skills.length ? ` — a role that builds directly on my experience in ${list(skills.map((s) => label(s, "en")), "and")}` : ""}.`,
      proof.length
        ? `In my experience so far, I have:\n${proof.map((p) => `– ${p}`).join("\n")}\nThese experiences taught me to work rigorously and with a focus on results, which I would be glad to bring to your team.`
        : `My background has given me skills I can apply directly in this role, and I would be glad to bring them to your team.`,
      extra || `[Add 1–2 sentences on what specifically draws you to ${company}: a project, a value, a product.]`,
      "I would welcome the opportunity to discuss how I can contribute. Thank you for your time and consideration.",
      `Kind regards,\n${settings.signature}`,
    ].join("\n\n");
  }
  return { subject, body, language: lang, generatedAt: new Date().toISOString() };
}

// ---------------------------------------------------------------- CV suggestions
function jobSnippet(job: Job, label: string): string {
  const res = skillRes(label);
  for (const sentence of job.description.split(/(?<=[.!?\n])\s+/)) {
    const n = ` ${norm(sentence)} `;
    if (res.some((r) => r.test(n))) return sentence.trim().slice(0, 140);
  }
  return "";
}

export async function suggestCvUpdates(job: Job, cvText: string, settings?: Settings): Promise<CvSuggestions> {
  const a = analyse(job, cvText, settings || ({ keywords: [], location: "" } as unknown as Settings));
  const fr = detectLanguage(cvText) === "fr";
  const s: CvSuggestion[] = [];

  s.push({
    section: fr ? "Titre / accroche" : "Headline / summary",
    change: fr
      ? `Reprenez l'intitulé du poste en tête de CV : « ${cleanTitle(job.title)}${a.matched.length ? ` – ${a.matched.slice(0, 3).join(", ")}` : ""} ».`
      : `Mirror the job title at the top of your CV: "${cleanTitle(job.title)}${a.matched.length ? ` – ${a.matched.slice(0, 3).join(", ")}` : ""}".`,
    why: fr ? "Les ATS et recruteurs lisent d'abord le titre." : "ATS filters and recruiters read the headline first.",
  });

  for (const label of a.missing.slice(0, 5)) {
    const snip = jobSnippet(job, label);
    s.push({
      section: fr ? "Compétences" : "Skills",
      change: fr ? `Si vous la maîtrisez, ajoutez « ${label} » avec un exemple concret.` : `If true, add "${label}" with a concrete example.`,
      why: snip ? (fr ? `L'offre mentionne : « ${snip} »` : `The posting says: "${snip}"`) : fr ? "Mentionné dans l'offre." : "Mentioned in the posting.",
    });
  }

  const proof = cvEvidence(cvText, a.matched, 2);
  for (const p of proof) {
    if (/\d/.test(p)) continue;
    s.push({
      section: fr ? "Expérience" : "Experience",
      change: fr ? `Chiffrez cette ligne (volume, délai, résultat) : « ${p} »` : `Quantify this bullet (volume, time, result): "${p}"`,
      why: fr ? "Elle correspond à l'offre ; un chiffre la rend plus convaincante." : "It matches the posting; a number makes it more convincing.",
    });
  }

  for (const langSkill of a.matched.filter((m) => ["English", "French", "Spanish", "German", "Italian", "Hindi", "Mandarin"].includes(m))) {
    if (!/\b(a1|a2|b1|b2|c1|c2|natif|native|bilingue|bilingual|courant|fluent|toeic|ielts|toefl)\b/.test(norm(cvText))) {
      s.push({
        section: fr ? "Langues" : "Languages",
        change: fr ? `Précisez votre niveau en ${langSkill} (ex. C1, courant).` : `State your ${langSkill} level (e.g. C1, fluent).`,
        why: fr ? "L'offre demande cette langue." : "The posting asks for this language.",
      });
      break;
    }
  }

  return {
    suggestions: s.slice(0, 8),
    keywords: [...a.missing, ...a.missingTerms].slice(0, 10),
    generatedAt: new Date().toISOString(),
  };
}
