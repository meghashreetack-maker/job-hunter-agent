"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Job, JobStatus, RunLog, Settings, Source } from "@/lib/types";
import type { DemoData } from "@/lib/demo";
import { SOURCE_LABELS } from "@/lib/types";

type Integrations = {
  gmail: boolean;
  gmailClient?: boolean;
  gmailAccount?: string | null;
  extensionToken: boolean;
  cron: boolean;
  storage: "redis" | "file";
};
type CvInfo = { fileName: string; uploadedAt: string; chars: number; preview: string; attachable: boolean } | null;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

const scoreColor = (s?: number) =>
  s == null ? "#6b7280" : s >= 8 ? "#34d399" : s >= 6 ? "#22d3ee" : s >= 4 ? "#fbbf24" : "#f87171";
const ago = (iso?: string) => {
  if (!iso) return "";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
};

function Score({ value }: { value?: number }) {
  if (value == null) return <div className="score none" style={{ ["--c" as string]: "#444", ["--p" as string]: 0 }}>—</div>;
  return (
    <div
      className="score"
      title={`Fit ${value}/10`}
      style={{ color: scoreColor(value), ["--c" as string]: scoreColor(value), ["--p" as string]: value * 10 }}
    >
      {value}
    </div>
  );
}

/** Clipboard copy that never throws: falls back to execCommand when the Clipboard API is blocked. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function ExtensionPanel({ notify }: { notify: (t: string, err?: boolean) => void }) {
  const [token, setToken] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  async function reveal() {
    try {
      const r = await api<{ token: string | null }>("/api/extension-token");
      if (!r.token) throw new Error("Set AUTH_SECRET in Vercel first");
      setToken(r.token);
      setShown(true);
    } catch (e) {
      notify((e as Error).message, true);
    }
  }
  const copy = (v: string, what: string) =>
    copyText(v).then((ok) => notify(ok ? `${what} copied` : "Your browser blocked copying — select the text and press Cmd+C", !ok));
  return (
    <div className="panel glass">
      <h2>Chrome extension</h2>
      <div className="small muted">Paste these into the extension&apos;s Settings.</div>
      <div className="field" style={{ marginTop: 10 }}>
        <label>Dashboard URL</label>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input className="input" readOnly value={origin} style={{ flex: 1, minWidth: 0 }} aria-label="Dashboard URL" />
          <button className="btn sm" onClick={() => copy(origin, "URL")}>Copy</button>
        </div>
      </div>
      <div className="field" style={{ marginTop: 8 }}>
        <label>Extension token</label>
        {shown && token ? (
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input className="input" readOnly type="password" value={token} style={{ flex: 1, minWidth: 0 }} aria-label="Extension token" />
            <button className="btn sm" onClick={() => copy(token, "Token")}>Copy</button>
          </div>
        ) : (
          <button className="btn sm" onClick={reveal}>Get token</button>
        )}
      </div>
    </div>
  );
}

function Spinner() {
  return <span className="spinner" aria-hidden />;
}

const DEMO_MSG = "Demo mode is read-only — this is sample data";

export default function Dashboard({ demo }: { demo?: DemoData } = {}) {
  const [jobs, setJobs] = useState<Job[]>(demo?.jobs ?? []);
  const [integrations, setIntegrations] = useState<Integrations | null>(null);
  const [runs, setRuns] = useState<RunLog[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [cv, setCv] = useState<CvInfo>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; err?: boolean } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const [q, setQ] = useState("");
  const [source, setSource] = useState<Source | "all">("all");
  const [status, setStatus] = useState<JobStatus | "active" | "all">("active");
  const [minScore, setMinScore] = useState(0);

  const fileRef = useRef<HTMLInputElement>(null);

  const notify = useCallback((text: string, err = false) => {
    setToast({ text, err });
    setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => {
    if (demo) return;
    const r = new URLSearchParams(location.search).get("gmail");
    if (!r) return;
    const msgs: Record<string, [string, boolean]> = {
      connected: ["Gmail connected — applications will be sent from your account", false],
      access_denied: ["Gmail connection cancelled", true],
      "missing-client": ["Add GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in Vercel first", true],
      "send-permission-not-granted": ["Google didn't grant permission to send email — tick the Gmail box and try again", true],
      "no-refresh-token": ["Google didn't return a long-lived token — remove the app's access at myaccount.google.com/permissions and connect again", true],
    };
    const [text, err] = msgs[r] || [`Gmail connection failed (${r})`, true];
    notify(text, err);
    history.replaceState(null, "", location.pathname);
  }, [demo, notify]);

  const disconnectGmail = async () => {
    setBusy("gmail");
    try {
      await api("/api/gmail/disconnect", { method: "POST" });
      notify("Gmail disconnected");
      await load();
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  };

  const load = useCallback(async () => {
    if (demo) {
      setIntegrations({ gmail: true, extensionToken: true, cron: true, storage: "redis" });
      setRuns(demo.runs);
      setSettings(demo.settings);
      setCv(demo.cv);
      setLoading(false);
      return;
    }
    try {
      const [j, s, st, c] = await Promise.all([
        api<{ jobs: Job[] }>("/api/jobs"),
        api<{ integrations: Integrations; runs: RunLog[] }>("/api/status"),
        api<{ settings: Settings }>("/api/settings"),
        api<{ cv: CvInfo }>("/api/cv"),
      ]);
      setJobs(j.jobs);
      setIntegrations(s.integrations);
      setRuns(s.runs);
      setSettings(st.settings);
      setCv(c.cv);
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setLoading(false);
    }
  }, [notify, demo]);

  useEffect(() => {
    load();
    if (demo) return;
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const replaceJob = (job: Job) => setJobs((prev) => prev.map((j) => (j.id === job.id ? job : j)));

  async function action(name: string, fn: () => Promise<void>) {
    if (demo) return notify(DEMO_MSG);
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  }

  const gradeAll = () =>
    action("grade", async () => {
      const r = await api<{ graded: number; errors: number; remaining: number }>("/api/grade", { method: "POST" });
      notify(`Graded ${r.graded}${r.errors ? ` · ${r.errors} errors` : ""} · ${r.remaining} pending`, r.errors > 0);
      await load();
    });

  const uploadCv = (file: File) =>
    action("cv", async () => {
      const fd = new FormData();
      fd.append("file", file);
      const r = await api<{ chars: number; attachable: boolean }>("/api/cv", { method: "POST", body: fd });
      notify(`CV loaded (${r.chars.toLocaleString()} characters)${r.attachable ? "" : " — too large to attach to emails"}`);
      await load();
    });

  const logout = async () => {
    if (demo) return void (location.href = "/login");
    await fetch("/api/logout", { method: "POST" });
    location.href = "/login";
  };

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return jobs.filter((j) => {
      if (source !== "all" && j.source !== source) return false;
      if (status === "active" && j.status === "dismissed") return false;
      if (status !== "active" && status !== "all" && j.status !== status) return false;
      if (minScore && (j.grade?.score ?? 0) < minScore) return false;
      if (needle && !`${j.title} ${j.company} ${j.location}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [jobs, q, source, status, minScore]);

  const stats = useMemo(() => {
    const graded = jobs.filter((j) => j.grade);
    const dayAgo = Date.now() - 86400_000;
    return {
      total: jobs.length,
      today: jobs.filter((j) => Date.parse(j.collectedAt) > dayAgo).length,
      avg: graded.length ? (graded.reduce((s, j) => s + (j.grade?.score || 0), 0) / graded.length).toFixed(1) : "—",
      strong: graded.filter((j) => (j.grade?.score || 0) >= (settings?.scoreThreshold ?? 7)).length,
      pending: jobs.filter((j) => !j.grade && j.status !== "dismissed").length,
      applied: jobs.filter((j) => j.sent || j.status === "applied").length,
    };
  }, [jobs, settings]);

  const current = jobs.find((j) => j.id === selected) || null;

  return (
    <main className="shell">
      {demo && (
        <div className="glass demo-banner">
          <span>
            <b>Live demo</b> — a fictional CV and 10 sample postings, scored by the app&apos;s real matcher. Click any job to see its fit
            analysis, cover letter and CV tips. Read-only: nothing is saved or sent.
          </span>
          <span className="row">
            <a className="btn sm" href="https://github.com/meghashreetack-maker/job-hunter-agent" target="_blank" rel="noopener noreferrer">Source code ↗</a>
            <a className="btn sm" href="/login">Owner login</a>
          </span>
        </div>
      )}
      <header className="topbar glass">
        <div className="brand">
          <div className="brand-logo">🔎</div>
          <div>
            <h1>
              Job Hunter Agent <span>for Meghashree Tack</span>
            </h1>
            <p>WTTJ · Indeed · HelloWork · Meteojob · LinkedIn — collected twice daily, graded against your CV</p>
          </div>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={gradeAll} disabled={!!busy || !cv}>
            {busy === "grade" ? <Spinner /> : "✦"} Grade pending ({stats.pending})
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()} disabled={!!busy}>
            {busy === "cv" ? <Spinner /> : "📄"} {cv ? "Replace CV" : "Upload CV"}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) uploadCv(f);
              e.target.value = "";
            }}
          />
          <button className="btn" onClick={() => (demo ? notify(DEMO_MSG) : setShowSettings(true))}>⚙ Settings</button>
          <button className="btn" onClick={logout} title="Log out">⎋</button>
        </div>
      </header>

      <section className="stats">
        {[
          ["Listings", stats.total, `${stats.today} in last 24h`],
          ["Average fit", stats.avg, "out of 10"],
          ["Strong matches", stats.strong, `score ≥ ${settings?.scoreThreshold ?? 7}`],
          ["Awaiting grade", stats.pending, cv ? "grades instantly" : "upload your CV"],
          ["Applications sent", stats.applied, "via Gmail"],
        ].map(([label, value, hint]) => (
          <div key={label as string} className="stat glass">
            <div className="label">{label}</div>
            <div className="value">{value}</div>
            <div className="hint">{hint}</div>
          </div>
        ))}
      </section>

      <div className="grid2">
        <section>
          <div className="toolbar glass">
            <input className="input search" placeholder="Search title, company, city…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
            <select className="input" value={source} onChange={(e) => setSource(e.target.value as Source | "all")} aria-label="Source">
              <option value="all">All sources</option>
              {Object.entries(SOURCE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Status">
              <option value="active">Active</option>
              <option value="new">New</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="applied">Applied</option>
              <option value="dismissed">Dismissed</option>
              <option value="all">Everything</option>
            </select>
            <label className="range">
              Min fit
              <input type="range" min={0} max={10} value={minScore} onChange={(e) => setMinScore(+e.target.value)} />
              <b style={{ color: "var(--text)", width: 16 }}>{minScore}</b>
            </label>
          </div>

          <div className="jobs">
            {loading ? (
              <div className="glass empty"><Spinner /></div>
            ) : filtered.length === 0 ? (
              <div className="glass empty">
                {jobs.length === 0 ? (
                  <>
                    <div style={{ fontSize: 34 }}>🛰️</div>
                    <p>No listings yet. Run the Chrome extension (or wait for its twice-daily run) to collect listings from the job boards.</p>
                  </>
                ) : (
                  "No listings match these filters."
                )}
              </div>
            ) : (
              filtered.map((j) => (
                <button
                  key={j.id}
                  className={`job glass ${(j.grade?.score ?? 0) >= (settings?.scoreThreshold ?? 7) ? "hot" : ""}`}
                  onClick={() => setSelected(j.id)}
                >
                  <Score value={j.grade?.score} />
                  <div style={{ minWidth: 0 }}>
                    <h3>{j.title}</h3>
                    <div className="meta">
                      <span>🏢 {j.company}</span>
                      {j.location && <span>📍 {j.location}</span>}
                      {j.contract && <span>📝 {j.contract}</span>}
                      <span>🕒 {ago(j.postedAt || j.collectedAt)}</span>
                    </div>
                    {j.grade ? (
                      <div className="summary">{j.grade.summary}</div>
                    ) : j.gradeError ? (
                      <div className="summary" style={{ color: "var(--red)" }}>Grading failed: {j.gradeError}</div>
                    ) : null}
                  </div>
                  <div style={{ display: "grid", gap: 6, justifyItems: "end" }}>
                    <span className={`chip src-${j.source}`}>{SOURCE_LABELS[j.source]}</span>
                    {j.status !== "new" && <span className={`chip st-${j.status}`}>{j.sent ? "✉ sent" : j.status}</span>}
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        <aside className="side">
          <div className="panel glass">
            <h2>Integrations</h2>
            {integrations &&
              (
                [
                  ["CV matching (built-in, no AI)", true],
                  ["Gmail sending", integrations.gmail],
                  ["Chrome extension token", integrations.extensionToken],
                  ["Twice-daily cron", integrations.cron],
                  [`Storage: ${integrations.storage === "redis" ? "Upstash Redis" : "local file"}`, integrations.storage === "redis" || process.env.NODE_ENV !== "production"],
                ] as [string, boolean][]
              ).map(([label, on]) => (
                <div className="integ" key={label}>
                  <span><span className={`dot ${on ? "on" : "off"}`} />{label}</span>
                  <span className="muted small">{demo && !label.startsWith("CV matching") ? "simulated" : on ? "ready" : "not set"}</span>
                </div>
              ))}
            {integrations && !demo && (
              <div style={{ marginTop: 10 }}>
                {integrations.gmail ? (
                  <div className="muted small" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span>Sending as {integrations.gmailAccount || "your Gmail account"}</span>
                    <span style={{ display: "flex", gap: 6 }}>
                      <a className="btn" href="/api/gmail/connect">Reconnect</a>
                      <button className="btn" disabled={busy === "gmail"} onClick={disconnectGmail}>Disconnect</button>
                    </span>
                  </div>
                ) : integrations.gmailClient ? (
                  <a className="btn primary" style={{ width: "100%", justifyContent: "center", display: "flex" }} href="/api/gmail/connect">
                    Connect Gmail
                  </a>
                ) : (
                  <div className="muted small">
                    Gmail needs a Google OAuth client first: add GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in Vercel, redeploy, then a
                    Connect Gmail button appears here.
                  </div>
                )}
              </div>
            )}
          </div>

          {!demo && <ExtensionPanel notify={notify} />}

          <div className="panel glass">
            <h2>Your CV</h2>
            {cv ? (
              <>
                <div className="small"><b>{cv.fileName}</b></div>
                <div className="muted small">Uploaded {ago(cv.uploadedAt)} · {cv.chars.toLocaleString()} chars{cv.attachable ? " · attachable" : ""}</div>
                <details style={{ marginTop: 8 }}>
                  <summary className="small muted" style={{ cursor: "pointer" }}>Extracted text preview</summary>
                  <div className="desc small" style={{ marginTop: 8, maxHeight: 200 }}>{cv.preview}…</div>
                </details>
              </>
            ) : (
              <p className="muted small" style={{ margin: 0 }}>Upload a PDF or Word CV — every listing is graded against it.</p>
            )}
          </div>

          <div className="panel glass">
            <h2>Activity <button className="btn sm" onClick={load}>Refresh</button></h2>
            <div className="runs">
              {runs.length === 0 && <div className="muted small">No runs yet.</div>}
              {runs.map((r) => (
                <div className="run" key={r.id}>
                  <div className="r1">
                    <span>
                      <span className={`dot ${r.ok ? "on" : "off"}`} />
                      {r.source === "grading" ? "CV grading" : r.source === "all" ? "All" : SOURCE_LABELS[r.source]}
                    </span>
                    <span className="muted">{ago(r.at)}</span>
                  </div>
                  <div className="msg">
                    {r.trigger} · {r.source === "grading" ? `${r.graded ?? 0} graded` : `${r.added} new / ${r.found} found`}
                    {r.message ? ` · ${r.message}` : ""}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {current && (
        <JobDrawer
          job={current}
          hasCv={!!cv}
          cvAttachable={!!cv?.attachable}
          gmailReady={!!integrations?.gmail}
          onClose={() => setSelected(null)}
          onUpdate={replaceJob}
          notify={notify}
          demo={demo ? { letter: demo.letters[current.id], cv: demo.cvTips[current.id] } : undefined}
        />
      )}
      {showSettings && settings && (
        <SettingsModal
          settings={settings}
          onClose={() => setShowSettings(false)}
          onSaved={(s) => {
            setSettings(s);
            setShowSettings(false);
            notify("Settings saved — the extension picks them up on its next run");
          }}
          notify={notify}
        />
      )}
      {toast && <div className={`toast ${toast.err ? "err" : ""}`} role="status">{toast.text}</div>}
    </main>
  );
}

// ------------------------------------------------------------------ drawer
type Tab = "fit" | "posting" | "letter" | "cv" | "send";

function JobDrawer({
  job,
  hasCv,
  cvAttachable,
  gmailReady,
  onClose,
  onUpdate,
  notify,
  demo,
}: {
  demo?: { letter?: import("@/lib/types").CoverLetter; cv?: import("@/lib/types").CvSuggestions };
  job: Job;
  hasCv: boolean;
  cvAttachable: boolean;
  gmailReady: boolean;
  onClose: () => void;
  onUpdate: (j: Job) => void;
  notify: (t: string, err?: boolean) => void;
}) {
  const [tab, setTab] = useState<Tab>("fit");
  const [busy, setBusy] = useState<string | null>(null);
  const [lang, setLang] = useState<"auto" | "fr" | "en">("auto");
  const [extra, setExtra] = useState("");
  const [to, setTo] = useState(job.applicationEmail || "");
  const [subject, setSubject] = useState(job.coverLetter?.subject || "");
  const [body, setBody] = useState(job.coverLetter?.body || "");
  const [attachCv, setAttachCv] = useState(cvAttachable);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    setSubject(job.coverLetter?.subject || "");
    setBody(job.coverLetter?.body || "");
  }, [job.coverLetter?.generatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !confirming && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, confirming]);

  const id = encodeURIComponent(job.id);
  async function run(name: string, url: string, init: RequestInit, done?: (j: Job) => void) {
    if (demo) {
      if (name === "status") {
        const next = { ...job, status: JSON.parse(String(init.body)).status as JobStatus };
        onUpdate(next);
      } else if (name === "letter" && demo.letter) {
        onUpdate({ ...job, coverLetter: { ...demo.letter, generatedAt: new Date().toISOString() } });
        notify("Letter built from the sample CV — in the real app you edit and send it");
      } else if (name === "cv" && demo.cv) {
        onUpdate({ ...job, cvSuggestions: demo.cv });
      } else if (name === "send") {
        setConfirming(false);
        notify("Sending is disabled in the demo — the real app sends via your Gmail after this confirmation");
      } else {
        notify(DEMO_MSG);
      }
      return;
    }
    setBusy(name);
    try {
      const r = await api<{ job: Job }>(url, init);
      onUpdate(r.job);
      done?.(r.job);
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  }
  const setStatus = (status: JobStatus) => run("status", `/api/jobs/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
  const regrade = () => run("grade", `/api/jobs/${id}/grade`, { method: "POST" });
  const genLetter = () =>
    run("letter", `/api/jobs/${id}/letter`, { method: "POST", body: JSON.stringify({ language: lang, extra }) }, () => notify("Letter built from your CV — fill in the [bracketed] line and review before sending"));
  const genCv = () => run("cv", `/api/jobs/${id}/cv-suggestions`, { method: "POST" });
  const saveDraft = () =>
    run(
      "save",
      `/api/jobs/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          applicationEmail: to,
          coverLetter: { ...(job.coverLetter || { language: "auto", generatedAt: new Date().toISOString() }), subject, body },
        }),
      },
      () => notify("Draft saved"),
    );
  const send = () =>
    run(
      "send",
      `/api/jobs/${id}/send`,
      { method: "POST", body: JSON.stringify({ approved: true, to, subject, body, attachCv, resend: !!job.sent }) },
      () => {
        setConfirming(false);
        notify(`✉ Application sent to ${to}`);
      },
    ).finally(() => setConfirming(false));

  const hasPlaceholder = /\[(Ajoutez|Add) [^\]]*\]/.test(body);
  const validEmail = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to.trim());
  const g = job.grade;

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={job.title}>
        <div className="drawer-head">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ display: "flex", gap: 14, alignItems: "center", minWidth: 0 }}>
              <Score value={g?.score} />
              <div style={{ minWidth: 0 }}>
                <h2>{job.title}</h2>
                <div className="muted small">
                  {job.company} · {job.location || "—"} {job.contract ? `· ${job.contract}` : ""} {job.salary ? `· ${job.salary}` : ""}
                </div>
              </div>
            </div>
            <button className="btn sm" onClick={onClose} aria-label="Close">✕</button>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <span className={`chip src-${job.source}`}>{SOURCE_LABELS[job.source]}</span>
            <a className="btn sm" href={job.url} target="_blank" rel="noopener noreferrer">Open posting ↗</a>
            {(["shortlisted", "dismissed", "new"] as JobStatus[])
              .filter((s) => s !== job.status)
              .map((s) => (
                <button key={s} className="btn sm" onClick={() => setStatus(s)} disabled={!!busy}>
                  {s === "shortlisted" ? "★ Shortlist" : s === "dismissed" ? "✕ Dismiss" : "↺ Reset"}
                </button>
              ))}
          </div>
          <div className="tabs" role="tablist">
            {(
              [
                ["fit", "Fit analysis"],
                ["posting", "Posting"],
                ["letter", "Cover letter"],
                ["cv", "CV updates"],
                ["send", job.sent ? "Sent ✓" : "Approve & send"],
              ] as [Tab, string][]
            ).map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="drawer-body">
          {tab === "fit" && (
            <>
              {g ? (
                <>
                  <div className="section glass">
                    <h4>Verdict · {g.recommendation}</h4>
                    <p style={{ margin: 0 }}>{g.summary}</p>
                  </div>
                  <div className="section glass">
                    <h4 style={{ color: "var(--green)" }}>Strengths</h4>
                    <ul className="clean">{g.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
                  </div>
                  <div className="section glass">
                    <h4 style={{ color: "var(--amber)" }}>Gaps</h4>
                    <ul className="clean">{g.gaps.map((s, i) => <li key={i}>{s}</li>)}</ul>
                  </div>
                  <div className="muted small">Graded {ago(g.gradedAt)} · {g.model}</div>
                </>
              ) : (
                <div className="section glass muted">{job.gradeError ? `Last attempt failed: ${job.gradeError}` : "Not graded yet."}</div>
              )}
              <div>
                <button className="btn" onClick={regrade} disabled={!!busy || !hasCv}>
                  {busy === "grade" ? <Spinner /> : "✦"} {g ? "Re-grade" : "Grade now"}
                </button>
                {!hasCv && <span className="muted small" style={{ marginLeft: 10 }}>Upload your CV first</span>}
              </div>
            </>
          )}

          {tab === "posting" && (
            <div className="section glass">
              <h4>Description</h4>
              <div className="desc">{job.description || "Only the listing card was captured. Open the posting for the full text."}</div>
              <div className="muted small" style={{ marginTop: 10 }}>
                Collected {ago(job.collectedAt)}{job.postedAt ? ` · posted ${ago(job.postedAt)}` : ""}
              </div>
            </div>
          )}

          {tab === "letter" && (
            <>
              <div className="section glass" style={{ display: "grid", gap: 10 }}>
                <div className="row">
                  <select className="input" value={lang} onChange={(e) => setLang(e.target.value as typeof lang)} aria-label="Language">
                    <option value="auto">Language: match posting</option>
                    <option value="fr">Français</option>
                    <option value="en">English</option>
                  </select>
                  <button className="btn primary" onClick={genLetter} disabled={!!busy || !hasCv}>
                    {busy === "letter" ? <Spinner /> : "✦"} {job.coverLetter ? "Rebuild" : "Build"} letter from template
                  </button>
                </div>
                <input className="input" placeholder="Optional: your sentence on why this company (replaces the [bracketed] placeholder)…" value={extra} onChange={(e) => setExtra(e.target.value)} />
              </div>
              {job.coverLetter || body ? (
                <div className="section glass" style={{ display: "grid", gap: 10 }}>
                  <div className="field">
                    <label>Subject</label>
                    <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Letter (editable)</label>
                    <textarea className="input" rows={16} value={body} onChange={(e) => setBody(e.target.value)} />
                  </div>
                  <div className="row">
                    <button className="btn" onClick={saveDraft} disabled={!!busy}>{busy === "save" ? <Spinner /> : "💾"} Save draft</button>
                    <button className="btn" onClick={() => copyText(body).then((ok) => notify(ok ? "Copied" : "Your browser blocked copying — select the text and press Cmd+C", !ok))}>Copy</button>
                    <button className="btn primary" onClick={() => setTab("send")}>Continue to send →</button>
                  </div>
                </div>
              ) : null}
            </>
          )}

          {tab === "cv" && (
            <>
              <button className="btn primary" onClick={genCv} disabled={!!busy || !hasCv} style={{ justifySelf: "start" }}>
                {busy === "cv" ? <Spinner /> : "✦"} {job.cvSuggestions ? "Refresh" : "Suggest"} CV updates for this job
              </button>
              {job.cvSuggestions && (
                <>
                  <div className="section glass" style={{ display: "grid", gap: 10 }}>
                    <h4>Suggested edits</h4>
                    {job.cvSuggestions.suggestions.map((s, i) => (
                      <div className="sugg" key={i}>
                        <b>{s.section}</b>
                        <div style={{ margin: "6px 0" }}>{s.change}</div>
                        <div className="muted small">Why: {s.why}</div>
                      </div>
                    ))}
                  </div>
                  <div className="section glass">
                    <h4>Missing ATS keywords</h4>
                    <div className="kw">{job.cvSuggestions.keywords.map((k) => <span className="chip" key={k}>{k}</span>)}</div>
                  </div>
                </>
              )}
            </>
          )}

          {tab === "send" && (
            <div className="section glass" style={{ display: "grid", gap: 12 }}>
              {job.sent && (
                <div className="confirm-box" style={{ background: "rgba(52,211,153,.08)", borderColor: "rgba(52,211,153,.4)" }}>
                  ✓ Sent to <b>{job.sent.to}</b> {ago(job.sent.sentAt)}{job.sent.attachedCv ? " with CV attached" : ""}.
                </div>
              )}
              {!gmailReady && <div className="confirm-box">Gmail isn&apos;t connected yet — use Connect Gmail in the Integrations panel.</div>}
              <div className="field">
                <label>Recruiter / application email</label>
                <input className="input" type="email" placeholder="recrutement@company.com" value={to} onChange={(e) => setTo(e.target.value)} />
                <span className="muted small">Find it in the posting. If the job only accepts applications on its site, apply there and use “Copy” on the letter.</span>
              </div>
              <div className="field">
                <label>Subject</label>
                <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} />
              </div>
              <div className="field">
                <label>Message</label>
                <textarea className="input" rows={12} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Generate a cover letter first, or write your message here." />
              </div>
              <label className="row small" style={{ cursor: cvAttachable ? "pointer" : "not-allowed" }}>
                <input type="checkbox" checked={attachCv && cvAttachable} disabled={!cvAttachable} onChange={(e) => setAttachCv(e.target.checked)} />
                Attach my CV {cvAttachable ? "" : "(original file not stored — re-upload a file under 700 KB)"}
              </label>
              {hasPlaceholder && (
                <div className="confirm-box">Replace the [bracketed] placeholder in the message with your own sentence before sending.</div>
              )}
              <div className="row">
                <button className="btn" onClick={saveDraft} disabled={!!busy}>💾 Save draft</button>
                <button className="btn primary" disabled={!gmailReady || !validEmail || !subject.trim() || !body.trim() || hasPlaceholder || !!busy} onClick={() => setConfirming(true)}>
                  ✉ Review &amp; approve…
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {confirming && (
        <>
          <div className="overlay" style={{ zIndex: 60 }} onClick={() => setConfirming(false)} />
          <div className="modal glass" role="alertdialog" aria-modal="true">
            <h3>Send this application?</h3>
            <p className="muted small">Nothing is sent until you click the button below.</p>
            <div className="confirm-box" style={{ display: "grid", gap: 4 }}>
              <div><b>To:</b> {to}</div>
              <div><b>Subject:</b> {subject}</div>
              <div><b>Job:</b> {job.title} — {job.company}</div>
              <div><b>Attachment:</b> {attachCv && cvAttachable ? "CV" : "none"}</div>
              {job.sent && <div style={{ color: "var(--amber)" }}>⚠ Already sent once to {job.sent.to}. This will send again.</div>}
            </div>
            <div className="desc" style={{ marginTop: 12, maxHeight: 220 }}>{body}</div>
            <div className="row" style={{ marginTop: 16, justifyContent: "flex-end" }}>
              <button className="btn" onClick={() => setConfirming(false)}>Cancel</button>
              <button className="btn primary" onClick={send} disabled={busy === "send"}>
                {busy === "send" ? <Spinner /> : "✓"} Approve &amp; send via Gmail
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ settings
function SettingsModal({
  settings,
  onClose,
  onSaved,
  notify,
}: {
  settings: Settings;
  onClose: () => void;
  onSaved: (s: Settings) => void;
  notify: (t: string, err?: boolean) => void;
}) {
  const [s, setS] = useState<Settings>(settings);
  const [kw, setKw] = useState(settings.keywords.join("\n"));
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const r = await api<{ settings: Settings }>("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ ...s, keywords: kw.split("\n").map((k) => k.trim()).filter(Boolean) }),
      });
      onSaved(r.settings);
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="overlay" style={{ zIndex: 60 }} onClick={onClose} />
      <div className="modal glass" role="dialog" aria-modal="true" aria-label="Settings" style={{ display: "grid", gap: 12 }}>
        <h3>Search settings</h3>
        <div className="field">
          <label>Keywords (one per line — each is searched on every board)</label>
          <textarea className="input" rows={4} value={kw} onChange={(e) => setKw(e.target.value)} />
        </div>
        <div className="row">
          <div className="field" style={{ flex: 1 }}>
            <label>Location (browser boards)</label>
            <input className="input" value={s.location} onChange={(e) => setS({ ...s, location: e.target.value })} />
          </div>
        </div>
        <div className="row">
          <div className="field">
            <label>Published within</label>
            <select className="input" value={s.publishedWithinDays} onChange={(e) => setS({ ...s, publishedWithinDays: +e.target.value as Settings["publishedWithinDays"] })}>
              {[1, 3, 7, 14, 31].map((d) => <option key={d} value={d}>{d} day{d > 1 ? "s" : ""}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Auto-shortlist at score ≥</label>
            <input className="input" type="number" min={1} max={10} value={s.scoreThreshold} onChange={(e) => setS({ ...s, scoreThreshold: +e.target.value })} />
          </div>
          <div className="field">
            <label>Max per source</label>
            <input className="input" type="number" min={10} max={150} value={s.maxPerSource} onChange={(e) => setS({ ...s, maxPerSource: +e.target.value })} />
          </div>
        </div>
        <div className="field">
          <label>Sources</label>
          <div className="row">
            {(Object.keys(SOURCE_LABELS) as Source[]).map((k) => (
              <label key={k} className="chip" style={{ cursor: "pointer" }}>
                <input type="checkbox" checked={s.sources[k]} onChange={(e) => setS({ ...s, sources: { ...s.sources, [k]: e.target.checked } })} />
                {SOURCE_LABELS[k]}
              </label>
            ))}
          </div>
        </div>
        <div className="field">
          <label>Letter signature</label>
          <input className="input" value={s.signature} onChange={(e) => setS({ ...s, signature: e.target.value })} />
        </div>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={save} disabled={saving}>{saving ? <Spinner /> : "Save"}</button>
        </div>
      </div>
    </>
  );
}
