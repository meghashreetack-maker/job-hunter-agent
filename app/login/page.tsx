"use client";
import { useState } from "react";

export default function Login() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
    setBusy(false);
    if (r.ok) location.href = "/";
    else setErr((await r.json().catch(() => ({}))).error || "Login failed");
  }
  return (
    <main className="login">
      <form className="glass" onSubmit={submit}>
        <div className="brand-logo" style={{ margin: "0 auto" }}>🔎</div>
        <h1 style={{ margin: 0, fontSize: 20 }}>Job Hunter Agent</h1>
        <p className="muted" style={{ margin: 0 }}>for Meghashree Tack</p>
        <input className="input" type="password" placeholder="Dashboard password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus aria-label="Password" />
        {err && <div style={{ color: "var(--red)", fontSize: 13 }}>{err}</div>}
        <button className="btn primary" disabled={busy || !pw} style={{ justifyContent: "center" }}>{busy ? "Checking…" : "Unlock"}</button>
        <a href="/demo" className="btn" style={{ justifyContent: "center" }}>View the live demo →</a>
      </form>
    </main>
  );
}
