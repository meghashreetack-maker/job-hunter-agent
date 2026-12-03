import "server-only";
import { gradeJob, suggestCvUpdates, writeCoverLetter } from "./matcher";
import { normalize } from "./normalize";
import { CoverLetter, CvSuggestions, DEFAULT_SETTINGS, Job, RawJob, RunLog, Settings } from "./types";

/**
 * Public, read-only demo: a fictional CV and fictional postings, run through the
 * real matcher so visitors see genuine scores, letters and CV tips. Nothing here
 * touches the real database.
 */
export const DEMO_CV = `Sample Candidate — Master in International Business (student), Paris
Talent Acquisition & Employer Branding

EXPERIENCE
HR & Recruitment Intern — Retail group, Paris (2025, 6 months)
- Managed sourcing on LinkedIn Recruiter and job boards for 15 store and head-office positions
- Conducted 120+ pre-qualification phone interviews and coordinated with hiring managers
- Created employer branding content for Instagram and LinkedIn, +30% applications on campus roles
- Maintained candidate pipelines in Workday (ATS) and weekly recruitment KPI reporting

Marketing & Events Assistant — Communication agency, Lyon (2024, 4 months)
- Organised student forums and campus events with 8 partner schools
- Built reporting dashboards in Excel and presentations in PowerPoint and Canva
- Supported market research and consumer behaviour studies for retail clients

EDUCATION
Master in International Business — Business school, Lyon (2024–2026)
Bachelor in Commerce — 2023

SKILLS
Recruitment, sourcing, interviews, employer branding, onboarding, Workday, LinkedIn Recruiter,
Excel, PowerPoint, Canva, social media, project management, event management

LANGUAGES
English (C1), French (B2), Hindi (native)`;

const DEMO_SETTINGS: Settings = {
  ...DEFAULT_SETTINGS,
  keywords: ["talent acquisition", "chargé de recrutement", "employer branding"],
  location: "Paris",
  signature: "Sample Candidate",
};

const H = 3600_000;
const RAW: (RawJob & { hoursAgo: number })[] = [
  {
    source: "wttj", hoursAgo: 2, title: "Stage – Chargé(e) de recrutement & marque employeur (H/F)", company: "Maison Lumière (demo)", location: "Paris", contract: "Stage",
    url: "https://www.welcometothejungle.com/fr/jobs?query=charg%C3%A9%20de%20recrutement",
    description: "Au sein de l'équipe RH, vous participerez au recrutement de nos talents boutiques et siège : rédaction et diffusion des annonces sur les job boards, sourcing sur LinkedIn, préqualification téléphonique et entretiens. Vous contribuerez à notre marque employeur sur les réseaux sociaux (Instagram, LinkedIn) et à l'organisation de forums écoles et relations écoles. Profil : étudiant(e) en école de commerce ou master RH, maîtrise du pack Office et d'un ATS, anglais courant. Vous êtes organisé(e) et à l'aise avec les managers opérationnels.",
  },
  {
    source: "linkedin", hoursAgo: 5, title: "Talent Acquisition Intern", company: "Northwind Tech (demo)", location: "Paris, Île-de-France (Hybrid)", contract: "Internship",
    url: "https://www.linkedin.com/jobs/search/?keywords=talent%20acquisition%20intern&location=Paris",
    description: "Join our Talent Acquisition team for a 6-month internship. You will source candidates on LinkedIn Recruiter, screen applications in our ATS (Greenhouse), run first interviews and coordinate interview loops with hiring managers. You will also help with employer branding campaigns and campus events. Requirements: student in HR or business school, fluent English, strong organisation, Excel. French is a plus.",
  },
  {
    source: "indeed", hoursAgo: 9, title: "Alternance – Assistant(e) RH recrutement (H/F)", company: "Groupe Atlas Services (demo)", location: "Paris (75)", contract: "Alternance",
    url: "https://fr.indeed.com/jobs?q=alternance+assistant+rh+recrutement&l=Paris",
    description: "Dans le cadre de votre alternance, vous assisterez l'équipe RH sur le recrutement : diffusion des annonces, tri des candidatures, entretiens téléphoniques, organisation des entretiens, onboarding des nouveaux collaborateurs. Vous participerez également à l'administration du personnel et au suivi des contrats de travail. Maîtrise d'Excel et du pack Office. Rythme 3 jours entreprise / 2 jours école.",
  },
  {
    source: "hellowork", hoursAgo: 14, title: "Chargé de communication marque employeur (F/H)", company: "Banque Horizon (demo)", location: "La Défense (92)", contract: "CDD",
    url: "https://www.hellowork.com/fr-fr/emploi/recherche.html?k=marque+employeur",
    description: "Vous pilotez la création de contenu marque employeur : posts LinkedIn et Instagram, vidéos témoignages, pages carrières. Vous organisez la présence de la banque sur les salons et forums écoles et suivez les KPI de vos campagnes. Profil Bac+5 communication ou marketing, 2 ans d'expérience en communication, excellente plume, maîtrise de Canva, anglais professionnel.",
  },
  {
    source: "meteojob", hoursAgo: 20, title: "Recruteur / Recruteuse junior – Grande distribution", company: "FreshMarket (demo)", location: "Lyon (69)", contract: "CDI",
    url: "https://www.meteojob.com/jobsearch/offers?what=recruteur+junior",
    description: "Vous gérez le recrutement des équipes magasins de la région : sourcing, approche directe, entretiens, relation avec les managers opérationnels et suivi des indicateurs. Première expérience en recrutement (stage ou alternance acceptés). Permis B. Maîtrise d'un ATS appréciée.",
  },
  {
    source: "francetravail", hoursAgo: 26, title: "Assistant ressources humaines (H/F)", company: "Clinique Saint-Roch (demo)", location: "75 - Paris 12e", contract: "CDD",
    url: "https://candidat.francetravail.fr/offres/recherche?motsCles=assistant+ressources+humaines",
    description: "Rattaché(e) à la DRH, vous assurez la gestion administrative du personnel (contrats, DPAE, mutuelle), la préparation des éléments de paie et le suivi de la formation. Vous participez ponctuellement au recrutement. Expérience de 2 ans minimum en administration du personnel. Connaissance du droit social et de la paie indispensable.",
  },
  {
    source: "linkedin", hoursAgo: 31, title: "Senior HR Business Partner", company: "Industrial Corp (demo)", location: "Lyon", contract: "Full-time",
    url: "https://www.linkedin.com/jobs/search/?keywords=senior%20hr%20business%20partner",
    description: "We are looking for a Senior HR Business Partner with at least 8 years of experience in employment law, payroll and talent management. You will lead people reviews, GPEC and labor relations with unions, and coach managers. Fluent French and English required. Experience with SAP SuccessFactors.",
  },
  {
    source: "wttj", hoursAgo: 38, title: "Campus Manager – Relations écoles (Stage 6 mois)", company: "Studio Nova (demo)", location: "Paris", contract: "Stage",
    url: "https://www.welcometothejungle.com/fr/jobs?query=campus%20manager",
    description: "Tu développes nos relations écoles : forums étudiants, salons, ateliers en campus, partenariats associatifs. Tu crées du contenu pour nos réseaux sociaux et tu suis les candidatures stages et alternances jusqu'à l'onboarding. Tu es étudiant(e) en école de commerce, à l'aise à l'oral, anglais courant, Canva et pack Office.",
  },
  {
    source: "indeed", hoursAgo: 44, title: "Business Developer junior (H/F)", company: "SaaSly (demo)", location: "Paris (75)", contract: "CDI",
    url: "https://fr.indeed.com/jobs?q=business+developer+junior&l=Paris",
    description: "Vous assurez la prospection de nouveaux clients PME, la qualification de leads et la négociation commerciale. Vous travaillez dans le CRM HubSpot et suivez vos KPI hebdomadaires. Première expérience en vente ou développement commercial souhaitée. Anglais courant.",
  },
  {
    source: "hellowork", hoursAgo: 52, title: "Comptable fournisseurs (H/F)", company: "Cabinet Fin (demo)", location: "Marseille (13)", contract: "CDI",
    url: "https://www.hellowork.com/fr-fr/emploi/recherche.html?k=comptable+fournisseurs",
    description: "Vous assurez la comptabilité fournisseurs, le rapprochement bancaire et la clôture mensuelle. 3 ans d'expérience minimum en comptabilité. Maîtrise de Sage et Excel.",
  },
];

export interface DemoData {
  jobs: Job[];
  letters: Record<string, CoverLetter>;
  cvTips: Record<string, CvSuggestions>;
  settings: Settings;
  cv: { fileName: string; uploadedAt: string; chars: number; preview: string; attachable: boolean };
  runs: RunLog[];
}

export async function buildDemo(): Promise<DemoData> {
  const now = Date.now();
  const jobs: Job[] = [];
  const letters: Record<string, CoverLetter> = {};
  const cvTips: Record<string, CvSuggestions> = {};

  for (const r of RAW) {
    const at = new Date(now - r.hoursAgo * H).toISOString();
    const base = normalize(r, at);
    if (!base) continue;
    const grade = await gradeJob(base, DEMO_CV, DEMO_SETTINGS);
    const job: Job = { ...base, postedAt: at, grade, status: grade.score >= DEMO_SETTINGS.scoreThreshold ? "shortlisted" : "new" };
    jobs.push(job);
    letters[job.id] = await writeCoverLetter(job, DEMO_CV, DEMO_SETTINGS);
    cvTips[job.id] = await suggestCvUpdates(job, DEMO_CV, DEMO_SETTINGS);
  }
  jobs.sort((a, b) => (b.grade?.score ?? 0) - (a.grade?.score ?? 0));

  const iso = (h: number) => new Date(now - h * H).toISOString();
  const runs: RunLog[] = [
    { id: "d1", at: iso(2), trigger: "extension", source: "wttj", found: 18, added: 2, ok: true },
    { id: "d2", at: iso(2.1), trigger: "extension", source: "linkedin", found: 25, added: 2, ok: true },
    { id: "d3", at: iso(2.2), trigger: "extension", source: "indeed", found: 22, added: 2, ok: true },
    { id: "d4", at: iso(6), trigger: "cron", source: "francetravail", found: 41, added: 1, ok: true },
    { id: "d5", at: iso(6), trigger: "cron", source: "grading", found: 0, added: 0, graded: jobs.length, ok: true, message: "0 errors, 0 still pending" },
  ];

  return {
    jobs,
    letters,
    cvTips,
    settings: DEMO_SETTINGS,
    cv: { fileName: "sample-cv.pdf", uploadedAt: iso(30), chars: DEMO_CV.length, preview: DEMO_CV.slice(0, 1500), attachable: true },
    runs,
  };
}
