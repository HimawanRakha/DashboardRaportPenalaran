"use client";
import { useState } from "react";

export default function LoginPage() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 to-white p-4">
      <form
        className="card w-full max-w-sm p-8"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr("");
          const r = await fetch("/api/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password: pw }),
          });
          setBusy(false);
          if (r.ok) window.location.href = "/";
          else setErr((await r.json()).error || "Gagal login");
        }}
      >
        <div className="text-xs font-semibold tracking-widest text-brand-600 uppercase">Dashboard Raport</div>
        <h1 className="mb-6 text-xl font-semibold">UKM Penalaran</h1>
        <label className="label" htmlFor="pw">
          Password pengurus
        </label>
        <input id="pw" type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
        <button className="btn-primary mt-5 w-full" disabled={busy || !pw}>
          {busy ? "Memeriksa…" : "Masuk"}
        </button>
      </form>
    </div>
  );
}
