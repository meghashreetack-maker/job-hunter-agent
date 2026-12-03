// Search URL builders for each board. Keep these in sync with what you'd type in the site's own search box.
export const SOURCES = {
  wttj: {
    label: "Welcome to the Jungle",
    url: (q, loc) =>
      `https://www.welcometothejungle.com/fr/jobs?query=${encodeURIComponent(q)}` +
      (loc ? `&aroundQuery=${encodeURIComponent(loc)}` : "") + `&sortBy=mostRecent`,
  },
  indeed: {
    label: "Indeed",
    url: (q, loc, days) =>
      `https://fr.indeed.com/jobs?q=${encodeURIComponent(q)}&l=${encodeURIComponent(loc || "France")}&sort=date&fromage=${Math.min(days, 14)}`,
  },
  hellowork: {
    label: "HelloWork",
    url: (q, loc) =>
      `https://www.hellowork.com/fr-fr/emploi/recherche.html?k=${encodeURIComponent(q)}` +
      (loc ? `&l=${encodeURIComponent(loc)}` : "") + `&st=date`,
  },
  meteojob: {
    label: "Meteojob",
    url: (q, loc) =>
      `https://www.meteojob.com/jobsearch/offers?what=${encodeURIComponent(q)}` + (loc ? `&where=${encodeURIComponent(loc)}` : ""),
  },
  linkedin: {
    label: "LinkedIn",
    url: (q, loc, days) =>
      `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(q)}&location=${encodeURIComponent(loc || "France")}` +
      `&f_TPR=r${Math.min(days, 30) * 86400}&sortBy=DD`,
  },
};

export function sourceForUrl(url) {
  const h = new URL(url).hostname;
  if (h.endsWith("welcometothejungle.com")) return "wttj";
  if (h.endsWith("indeed.com")) return "indeed";
  if (h.endsWith("hellowork.com")) return "hellowork";
  if (h.endsWith("meteojob.com")) return "meteojob";
  if (h.endsWith("linkedin.com")) return "linkedin";
  return null;
}
