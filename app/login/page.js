"use client";
import { useState } from "react";
import { Lock, TriangleAlert } from "lucide-react";

export default function Login() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function go(e) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
    if (r.ok) window.location.href = "/";
    else { setErr((await r.json()).error || "Login failed"); setBusy(false); }
  }
  return (
    <main className="login">
      <form className="card" onSubmit={go}>
        <svg width="48" height="48" viewBox="0 0 34 34" aria-hidden="true">
          <rect width="34" height="34" rx="10" fill="#13233a" />
          <path d="M8 22a9 9 0 0 1 18 0" fill="none" stroke="#2c4466" strokeWidth="3" strokeLinecap="round" />
          <path d="M8 22a9 9 0 0 1 13.5-7.8" fill="none" stroke="#d9a441" strokeWidth="3" strokeLinecap="round" />
          <path d="M17 22 L22.5 15.5" stroke="#e9eef6" strokeWidth="2" strokeLinecap="round" />
          <circle cx="17" cy="22" r="2.2" fill="#e9eef6" />
        </svg>
        <h1>Welcome back, Dele</h1>
        <p className="muted small">Enter your password to open your trading dashboard.</p>
        <label htmlFor="pw">Password</label>
        <input id="pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus autoComplete="current-password" />
        {err && <div className="callout danger" style={{ marginTop: 10 }}><TriangleAlert size={16} /><div>{err}</div></div>}
        <button className="btn primary block" style={{ marginTop: 16 }} disabled={busy || !pw}><Lock size={16} />{busy ? "Checking…" : "Log in"}</button>
      </form>
    </main>
  );
}
