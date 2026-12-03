export const dynamic = "force-dynamic";

const VARS: { key: string; alt?: string; label: string; required?: boolean; help: string }[] = [
  { key: "DASHBOARD_PASSWORD", label: "Dashboard password", required: true, help: "Any password you choose. Unlocks this dashboard." },
  { key: "AUTH_SECRET", label: "Session secret", required: true, help: "Random string: openssl rand -hex 32" },
  { key: "CRON_SECRET", label: "Cron secret", help: "Random string. Lets Vercel Cron run the twice-daily collection." },
  { key: "EXTENSION_TOKEN", label: "Extension token", help: "Random string. Paste the same value into the Chrome extension settings." },
  { key: "GEMINI_API_KEY", label: "Gemini API key", help: "aistudio.google.com/apikey — grades jobs and writes letters." },
  { key: "FT_CLIENT_ID", label: "France Travail client ID", help: "francetravail.io → your app → API Offres d'emploi." },
  { key: "FT_CLIENT_SECRET", label: "France Travail client secret", help: "Same app as above." },
  { key: "GMAIL_CLIENT_ID", label: "Gmail OAuth client ID", help: "Google Cloud → Gmail API → OAuth client (Desktop)." },
  { key: "GMAIL_CLIENT_SECRET", label: "Gmail OAuth client secret", help: "Same client as above." },
  { key: "GMAIL_REFRESH_TOKEN", label: "Gmail refresh token", help: "Run node scripts/gmail-token.mjs locally." },
  { key: "KV_REST_API_URL", alt: "UPSTASH_REDIS_REST_URL", label: "Upstash Redis", help: "Vercel → Storage → Upstash Redis → Connect (added automatically)." },
];

export default function Setup() {
  const rows = VARS.map((v) => ({ ...v, set: Boolean(process.env[v.key] || (v.alt && process.env[v.alt])) }));
  const done = rows.filter((r) => r.set).length;
  return (
    <main className="shell" style={{ maxWidth: 760 }}>
      <header className="topbar glass">
        <div className="brand">
          <div className="brand-logo">🔒</div>
          <div>
            <h1>Job Hunter Agent <span>for Meghashree Tack</span></h1>
            <p>Deployed successfully — finish setup to unlock the dashboard ({done}/{rows.length} configured)</p>
          </div>
        </div>
      </header>
      <section className="panel glass">
        <h2>Environment variables</h2>
        <p className="muted small" style={{ marginTop: 0 }}>
          Add these in Vercel → Project → Settings → Environment Variables (tick Production), then redeploy.
          Values are never shown here — only whether each one is set.
        </p>
        {rows.map((r) => (
          <div className="integ" key={r.key} style={{ alignItems: "flex-start", gap: 12 }}>
            <div>
              <div><span className={`dot ${r.set ? "on" : "off"}`} /><code>{r.key}</code>{r.required && !r.set ? <b style={{ color: "var(--red)" }}> · required</b> : null}</div>
              <div className="muted small" style={{ marginLeft: 16 }}>{r.label} — {r.help}</div>
            </div>
            <span className="muted small" style={{ whiteSpace: "nowrap" }}>{r.set ? "set" : "missing"}</span>
          </div>
        ))}
      </section>
    </main>
  );
}
