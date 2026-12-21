"use client";
import { useState } from "react";
import { api, useData } from "@/lib/client/api";
import type { TableName } from "@/lib/types";
import { Badge, Loading, PageHeader, toast } from "@/components/ui";

type Status = { storage: "supabase" | "local"; smtp: boolean; mailFrom: string | null; auth: boolean; vercel: boolean };

export default function SettingsPage() {
  const { data, loading } = useData(() => api.get<Status>("/api/status"));
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);

  if (loading && !data) return <Loading />;
  if (!data) return null;

  const backup = async () => {
    const tables: TableName[] = ["periods", "departments", "staff", "scores", "templates", "email_logs"];
    const out: Record<string, unknown> = { exported_at: new Date().toISOString() };
    for (const t of tables) out[t] = await api.list(t);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
    a.download = `backup-raport-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  return (
    <>
      <PageHeader title="Pengaturan" desc="Status koneksi. Nilai rahasia (password, kunci) diatur lewat Environment Variables, bukan di halaman ini." />
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card space-y-3 p-5">
          <h2 className="font-semibold">Status</h2>
          <Row label="Database & file">
            {data.storage === "supabase" ? <Badge tone="green">Supabase</Badge> : <Badge tone="amber">Lokal (.data/)</Badge>}
          </Row>
          <Row label="Email (SMTP)">
            {data.smtp ? <Badge tone="green">Aktif · {data.mailFrom}</Badge> : <Badge tone="amber">Belum diatur — simulasi</Badge>}
          </Row>
          <Row label="Password login">{data.auth ? <Badge tone="green">Aktif</Badge> : <Badge tone="red">Tidak ada (APP_PASSWORD kosong)</Badge>}</Row>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="font-semibold">Tes kirim email</h2>
          <p className="text-xs text-zinc-500">Kirim email percobaan untuk memastikan SMTP sudah benar sebelum mengirim raport.</p>
          <div className="flex gap-2">
            <input className="input" type="email" placeholder="email@contoh.com" value={to} onChange={(e) => setTo(e.target.value)} />
            <button
              className="btn-primary shrink-0"
              disabled={busy || !to}
              onClick={async () => {
                setBusy(true);
                try {
                  await api.post("/api/test-email", { to });
                  toast(`Email tes terkirim ke ${to}`);
                } catch (e) {
                  toast((e as Error).message, "err");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Kirim tes
            </button>
          </div>
        </section>

        <section className="card space-y-3 p-5 md:col-span-2">
          <h2 className="font-semibold">Environment variables</h2>
          <p className="text-sm text-zinc-600">
            Diisi di file <code>.env.local</code> (lokal) atau di Vercel → Project → Settings → Environment Variables. Panduan lengkap ada di <code>README.md</code>.
          </p>
          <pre className="overflow-x-auto rounded-lg bg-zinc-900 p-4 text-xs text-zinc-100">{`APP_PASSWORD=password-untuk-login-pengurus
AUTH_SECRET=teks-acak-panjang

SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...   # Supabase → Project Settings → API

SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=emailpengirim@gmail.com
SMTP_PASS=app-password-16-digit    # Google Account → Security → App passwords
MAIL_FROM_NAME=Personalia UKM Penalaran`}</pre>
        </section>

        <section className="card space-y-3 p-5 md:col-span-2">
          <h2 className="font-semibold">Backup</h2>
          <p className="text-sm text-zinc-600">Unduh semua data (periode, departemen, staff, nilai, template, riwayat kirim) sebagai file JSON — simpan sebelum serah terima kepengurusan.</p>
          <button className="btn-secondary" onClick={backup}>⬇ Download backup JSON</button>
        </section>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-zinc-600">{label}</span>
      {children}
    </div>
  );
}
