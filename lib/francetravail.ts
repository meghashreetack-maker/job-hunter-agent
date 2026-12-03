import "server-only";
import { RawJob, Settings } from "./types";

/**
 * France Travail "Offres d'emploi v2" — OAuth2 client-credentials flow.
 * Register an app at https://francetravail.io and subscribe it to the
 * "API Offres d'emploi" to get FT_CLIENT_ID / FT_CLIENT_SECRET.
 */
const TOKEN_URL = "https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire";
const SEARCH_URL = "https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search";
const SCOPE = "api_offresdemploiv2 o2dsoffre";

let cached: { token: string; exp: number } | null = null;

export function franceTravailConfigured() {
  return Boolean(process.env.FT_CLIENT_ID && process.env.FT_CLIENT_SECRET);
}

async function getToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 30_000) return cached.token;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: process.env.FT_CLIENT_ID!,
      client_secret: process.env.FT_CLIENT_SECRET!,
      scope: SCOPE,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`France Travail OAuth2 failed: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: data.access_token, exp: Date.now() + data.expires_in * 1000 };
  return data.access_token;
}

interface FtOffer {
  id: string;
  intitule: string;
  description?: string;
  dateCreation?: string;
  lieuTravail?: { libelle?: string };
  entreprise?: { nom?: string };
  typeContratLibelle?: string;
  typeContrat?: string;
  salaire?: { libelle?: string };
  origineOffre?: { urlOrigine?: string };
}

export async function searchFranceTravail(settings: Settings): Promise<RawJob[]> {
  if (!franceTravailConfigured()) throw new Error("FT_CLIENT_ID / FT_CLIENT_SECRET not configured");
  const token = await getToken();
  const out = new Map<string, RawJob>();
  const perKeyword = Math.max(10, Math.min(150, settings.maxPerSource));

  for (const kw of settings.keywords.slice(0, 6)) {
    const params = new URLSearchParams({
      motsCles: kw,
      range: `0-${perKeyword - 1}`,
      publieeDepuis: String(settings.publishedWithinDays),
      sort: "1", // most recent first
    });
    if (settings.ftDepartement) params.set("departement", settings.ftDepartement);

    const res = await fetch(`${SEARCH_URL}?${params}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (res.status === 204) continue; // no results
    if (!res.ok && res.status !== 206) {
      throw new Error(`France Travail search "${kw}" failed: ${res.status} ${await res.text()}`);
    }
    const data = (await res.json()) as { resultats?: FtOffer[] };
    for (const o of data.resultats || []) {
      out.set(o.id, {
        source: "francetravail",
        externalId: o.id,
        title: o.intitule,
        company: o.entreprise?.nom,
        location: o.lieuTravail?.libelle,
        url: o.origineOffre?.urlOrigine || `https://candidat.francetravail.fr/offres/recherche/detail/${o.id}`,
        description: o.description,
        contract: o.typeContratLibelle || o.typeContrat,
        salary: o.salaire?.libelle,
        postedAt: o.dateCreation,
      });
    }
    await new Promise((r) => setTimeout(r, 250)); // stay well under the API rate limit
  }
  return [...out.values()];
}
