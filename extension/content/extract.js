// Injected on demand into a job-board tab. Reads the listings already rendered for the
// logged-in user — it does not solve CAPTCHAs or try to get around bot checks. If the site
// shows a challenge page, it reports "blocked" so you can open the site yourself.
(() => {
  if (window.__jhExtract) return;

  const txt = (el) => (el ? (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim() : "");
  const pick = (root, sels) => {
    for (const s of sels) {
      const el = root.querySelector(s);
      if (el && txt(el)) return txt(el);
    }
    return "";
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const abs = (href) => { try { return new URL(href, location.href).toString(); } catch { return ""; } };

  const SITES = {
    wttj: {
      link: /\/companies\/[^/]+\/jobs\/[^/?#]+/,
      card: ["li", "article", "[data-testid*='search-results-list-item']"],
      company: ["[data-testid*='company']", "span[class*='Company']", "h3 + div span", "img[alt] ~ span"],
      location: ["[data-testid*='location']", "i[name='location'] + span", "[class*='location']"],
      title: ["h4", "h3", "h2"],
    },
    indeed: {
      link: /[?&](jk|vjk)=[a-f0-9]+/i,
      linkSelector: "a[data-jk], a.jcs-JobTitle, h2.jobTitle a",
      card: ["div.job_seen_beacon", "li", "td.resultContent"],
      title: ["h2.jobTitle span[title]", "h2.jobTitle"],
      company: ["[data-testid='company-name']", ".companyName"],
      location: ["[data-testid='text-location']", ".companyLocation"],
      snippet: ["[data-testid='jobsnippet_footer']", ".job-snippet", "[data-testid='belowJobSnippet']"],
      salary: ["[data-testid='attribute_snippet_testid']", ".salary-snippet-container"],
    },
    hellowork: {
      link: /\/fr-fr\/emplois\/\d+\.html/,
      card: ["li", "article", "[data-cy='serpCard']"],
      title: ["h3 > span:first-child", "h3 p:first-child", "h3", "h2"],
      company: ["h3 > span:nth-child(2)", "h3 p:nth-child(2)", "[data-cy='companyName']", "[class*='company']"],
      location: ["[data-cy='localisationCard']", "[class*='location']"],
      contract: ["[data-cy='contractCard']", "[data-cy='contractTag']"],
    },
    meteojob: {
      link: /meteojob\.com\/jobs\/\d+|\/offre-d-emploi-[^?#]+/,
      card: ["article", "li", "[class*='offer-card']"],
      title: ["h2", "h3", "[class*='title']"],
      company: ["h2 + p", "[class*='company']"],
      location: ["span.cc-badge-gray", "[class*='location']"],
      contract: ["span.cc-badge-gray + span.cc-badge-gray", "[class*='contract']"],
      salary: ["span.cc-badge-sky"],
    },
    linkedin: {
      link: /\/jobs\/view\/(?:[^/]*-)?\d{6,}/,
      card: ["li[data-occludable-job-id]", "div.job-card-container", "li", "div.base-card"],
      title: [".job-card-list__title--link strong", ".job-card-list__title", ".base-search-card__title", "a strong"],
      company: [".artdeco-entity-lockup__subtitle", ".job-card-container__primary-description", ".base-search-card__subtitle"],
      location: [".artdeco-entity-lockup__caption", ".job-card-container__metadata-item", ".job-search-card__location"],
    },
  };

  // LinkedIn's current results page renders cards as buttons with the job id in an attribute, not as links.
  const LI_CARD = "[role='button'][componentkey^='job-card-component-ref-']";
  const liCards = () => [...document.querySelectorAll(LI_CARD)];

  function linkedinJobs(max) {
    const out = [];
    const seen = new Set();
    for (const card of liCards()) {
      const id = (card.getAttribute("componentkey").match(/(\d{6,})$/) || [])[1];
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const ps = [...card.querySelectorAll("p")];
      const title = txt(ps[0]?.querySelector("span[aria-hidden='true']")) || txt(ps[0]);
      if (title.length < 3) continue;
      out.push({
        source: "linkedin", title: title.slice(0, 250), company: txt(ps[1]), location: txt(ps[2]), contract: "", salary: "",
        description: txt(card).slice(0, 1500), url: `https://www.linkedin.com/jobs/view/${id}/`,
      });
      if (out.length >= max) break;
    }
    return out;
  }

  /** Open one LinkedIn card and read its description from the side panel. */
  async function linkedinDetail(url) {
    const id = url.match(/(\d{6,})/)[1];
    const card = document.querySelector(`[role='button'][componentkey='job-card-component-ref-${id}']`);
    if (!card) return null;
    card.click();
    for (let i = 0; i < 10; i++) {
      await sleep(600);
      if (new URLSearchParams(location.search).get("currentJobId") !== id) continue;
      const h = [...document.querySelectorAll("h2")].find((e) => /about the job|à propos de l.offre/i.test(txt(e)));
      let el = h;
      for (let k = 0; k < 6 && el && (el.innerText || "").length < 200; k++) el = el.parentElement;
      const d = (el?.innerText || "").replace(/^(about the job|à propos de l.offre[^\n]*)\s*/i, "").trim();
      if (d.length > 150 && d !== linkedinDetail.last) { linkedinDetail.last = d; return { description: d }; }
    }
    return null;
  }

  function looksBlocked() {
    const t = (document.title + " " + txt(document.body).slice(0, 2000)).toLowerCase();
    return /just a moment|attention required|verify you are human|captcha|security check|vérifiez que vous êtes humain|unusual traffic|request blocked|access denied/.test(t);
  }

  function findCard(a, cardSels) {
    for (const s of cardSels) {
      const c = a.closest(s);
      if (c && txt(c).length < 2500) return c;
    }
    let el = a;
    for (let i = 0; i < 5 && el.parentElement; i++) {
      el = el.parentElement;
      if (txt(el).length > 60) return el;
    }
    return a;
  }

  async function autoScroll(maxSteps = 8) {
    const list = document.querySelector(".jobs-search-results-list, .scaffold-layout__list > div") || null;
    for (let i = 0; i < maxSteps; i++) {
      if (list) list.scrollBy(0, 1200); else window.scrollBy(0, 1200);
      await sleep(600);
    }
    window.scrollTo(0, 0);
  }

  async function detailFromJsonLd(url) {
    try {
      const res = await fetch(url, { credentials: "include", signal: AbortSignal.timeout(12000) });
      if (!res.ok) return null;
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
        let data;
        try { data = JSON.parse(s.textContent); } catch { continue; }
        const items = [].concat(data["@graph"] || data);
        const jp = items.find((x) => x && (x["@type"] === "JobPosting" || (Array.isArray(x["@type"]) && x["@type"].includes("JobPosting"))));
        if (jp) {
          const tmp = document.createElement("div");
          tmp.innerHTML = jp.description || "";
          return {
            description: (tmp.innerText || tmp.textContent || "").trim(),
            company: jp.hiringOrganization?.name,
            postedAt: jp.datePosted,
            contract: Array.isArray(jp.employmentType) ? jp.employmentType.join(", ") : jp.employmentType,
          };
        }
      }
    } catch {}
    return null;
  }

  window.__jhExtract = async (source, opts = {}) => {
    const cfg = SITES[source];
    if (!cfg) return { status: "error", message: `Unknown source ${source}`, jobs: [] };
    if (looksBlocked()) return { status: "blocked", message: "Bot check / login wall shown — open the site manually once, then retry.", jobs: [] };

    // wait for listings to render (SPA boards)
    for (let i = 0; i < 20; i++) {
      if ([...document.querySelectorAll("a[href]")].some((a) => cfg.link.test(a.href))) break;
      if (source === "linkedin" && liCards().length) break;
      await sleep(500);
    }
    if (source === "wttj" && document.querySelector("[data-testid='jobs-hero-search-input']") && ![...document.querySelectorAll("a[href]")].some((a) => cfg.link.test(a.href)))
      return { status: "blocked", message: "Welcome to the Jungle only shows results when signed in — sign in there in Chrome, then retry.", jobs: [] };
    if (opts.scroll !== false) await autoScroll(source === "linkedin" ? 10 : 5);

    const anchors = [...document.querySelectorAll(cfg.linkSelector || "a[href]")].filter((a) => cfg.link.test(a.href) || (source === "indeed" && a.dataset.jk));
    const seen = new Set();
    const jobs = source === "linkedin" ? linkedinJobs(opts.max || 40) : [];
    const viaCards = jobs.length > 0;
    for (const a of viaCards ? [] : anchors) {
      let url = abs(a.getAttribute("href"));
      if (source === "indeed" && a.dataset.jk) url = `https://fr.indeed.com/viewjob?jk=${a.dataset.jk}`;
      const key = url.split("#")[0].replace(/[?&](refId|trackingId|trk|eBP|tk|from)=[^&]*/g, "");
      if (!url || seen.has(key)) continue;
      seen.add(key);
      const card = findCard(a, cfg.card);
      const title = pick(card, cfg.title || []) || txt(a);
      if (!title || title.length < 3) continue;
      jobs.push({
        source,
        title: title.slice(0, 250),
        company: pick(card, cfg.company || []),
        location: pick(card, cfg.location || []),
        contract: pick(card, cfg.contract || []),
        salary: pick(card, cfg.salary || []),
        description: (pick(card, cfg.snippet || []) || txt(card)).slice(0, 1500),
        url,
      });
      if (jobs.length >= (opts.max || 40)) break;
    }

    // Optional: enrich the first few with the full description from the posting's JSON-LD,
    // fetched politely one at a time from the same site.
    const enrich = Math.min(jobs.length, opts.enrich ?? 0);
    for (let i = 0; i < enrich; i++) {
      const d = await (viaCards ? linkedinDetail(jobs[i].url) : detailFromJsonLd(jobs[i].url));
      if (d) {
        if (d.description) jobs[i].description = d.description.slice(0, 12000);
        if (d.company && !jobs[i].company) jobs[i].company = d.company;
        if (d.postedAt) jobs[i].postedAt = d.postedAt;
        if (d.contract && !jobs[i].contract) jobs[i].contract = d.contract;
      }
      await sleep(1500 + Math.random() * 1500);
    }

    return { status: jobs.length ? "ok" : "empty", message: jobs.length ? "" : "No listings found on page (layout may have changed)", jobs };
  };
})();
