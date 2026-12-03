import { SOURCES, sourceForUrl } from "./sources.js";

const DEFAULTS = {
  dashboardUrl: "http://localhost:3000",
  token: "",
  times: ["08:30", "18:30"], // twice a day, local time
  enrich: 8, // full descriptions fetched per source per keyword
  maxKeywords: 3,
};

async function getOpts() {
  return { ...DEFAULTS, ...(await chrome.storage.sync.get(Object.keys(DEFAULTS))) };
}

// ---------- scheduling ----------
function nextAt(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  if (d <= new Date()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

async function schedule() {
  const { times } = await getOpts();
  await chrome.alarms.clearAll();
  times.slice(0, 4).forEach((t, i) => chrome.alarms.create(`collect-${i}`, { when: nextAt(t), periodInMinutes: 1440 }));
}

chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.alarms.onAlarm.addListener((a) => a.name.startsWith("collect-") && runAll("extension"));

// ---------- dashboard API ----------
async function api(path, init = {}) {
  const { dashboardUrl, token } = await getOpts();
  if (!token) throw new Error("Set your extension token in the extension options");
  const res = await fetch(dashboardUrl.replace(/\/$/, "") + path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`${path} → ${res.status} ${await res.text()}`);
  return res.json();
}

// ---------- tab helpers ----------
function waitForLoad(tabId, timeout = 30000) {
  return new Promise((resolve) => {
    const done = () => { chrome.tabs.onUpdated.removeListener(l); clearTimeout(t); resolve(); };
    const l = (id, info) => id === tabId && info.status === "complete" && done();
    const t = setTimeout(done, timeout);
    chrome.tabs.onUpdated.addListener(l);
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function extractFromTab(tabId, source, opts) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["content/extract.js"] });
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    func: (s, o) => window.__jhExtract(s, o),
    args: [source, opts],
  });
  return result || { status: "error", message: "No result", jobs: [] };
}

// ---------- runs ----------
let running = false;

async function setStatus(text) {
  await chrome.storage.local.set({ lastStatus: { text, at: new Date().toISOString() } });
}

export async function runAll(trigger = "extension") {
  if (running) return;
  running = true;
  const summary = [];
  try {
    const opts = await getOpts();
    const cfg = await api("/api/extension/config");
    const keywords = (cfg.keywords || []).slice(0, opts.maxKeywords);
    for (const [source, def] of Object.entries(SOURCES)) {
      if (cfg.sources && cfg.sources[source] === false) continue;
      let all = [], status = "ok", message = "";
      for (const kw of keywords) {
        await setStatus(`Collecting ${def.label} — “${kw}”…`);
        const tab = await chrome.tabs.create({ url: def.url(kw, cfg.location, cfg.publishedWithinDays || 3), active: false });
        try {
          await waitForLoad(tab.id);
          await sleep(3000);
          const r = await extractFromTab(tab.id, source, { max: cfg.maxPerSource || 40, enrich: opts.enrich });
          all = all.concat(r.jobs);
          if (r.status !== "ok") { status = r.status; message = r.message; }
          if (r.status === "blocked") break; // don't keep hitting a site that is challenging us
        } catch (e) {
          status = "error"; message = String(e.message || e);
        } finally {
          chrome.tabs.remove(tab.id).catch(() => {});
        }
        await sleep(4000 + Math.random() * 4000);
      }
      try {
        const res = await api("/api/extension/ingest", { method: "POST", body: JSON.stringify({ source, jobs: all, status, message, trigger }) });
        summary.push(`${def.label}: +${res.added}/${all.length}${status === "blocked" ? " (blocked)" : ""}`);
      } catch (e) {
        summary.push(`${def.label}: upload failed`);
      }
    }
    await setStatus(`Done · ${summary.join(" · ")}`);
    chrome.notifications.create({ type: "basic", iconUrl: "icon.png", title: "Job Hunter", message: summary.join("\n") || "Nothing collected" });
  } catch (e) {
    await setStatus(`Error: ${e.message || e}`);
  } finally {
    running = false;
  }
}

/** Manual: extract the listings on the tab you are looking at right now. */
async function extractCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const source = tab?.url && sourceForUrl(tab.url);
  if (!source) throw new Error("Open a search results page on WTTJ, Indeed, HelloWork, Meteojob or LinkedIn first");
  const { enrich } = await getOpts();
  const r = await extractFromTab(tab.id, source, { max: 60, enrich, scroll: true });
  const res = await api("/api/extension/ingest", { method: "POST", body: JSON.stringify({ source, jobs: r.jobs, status: r.status, message: r.message, trigger: "manual" }) });
  const text = `${SOURCES[source].label}: ${r.jobs.length} found, ${res.added} new${r.status === "blocked" ? " — page is showing a bot check" : ""}`;
  await setStatus(text);
  return text;
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.type === "runAll") { runAll("manual"); reply({ started: true }); }
  else if (msg.type === "extractCurrent") { extractCurrentTab().then((t) => reply({ ok: true, text: t }), (e) => reply({ ok: false, text: e.message })); return true; }
  else if (msg.type === "reschedule") { schedule().then(() => reply({ ok: true })); return true; }
  else if (msg.type === "ping") { api("/api/extension/config").then(() => reply({ ok: true }), (e) => reply({ ok: false, text: e.message })); return true; }
});
