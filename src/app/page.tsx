"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { api, useData } from "@/lib/client/api";
import { checkCompleteness } from "@/lib/scoring";
import type { Department, EmailLog, Period, Score, Staff, Template } from "@/lib/types";
import { resolveTemplate, templateIdFor } from "@/lib/util";
import { Badge, ErrorBox, Loading, PageHeader, Progress } from "@/components/ui";
import { defaultPeriodId, PeriodPicker } from "@/components/PeriodPicker";

export default function DashboardPage() {
  const base = useData(async () => {
    const [periods, departments, staff, templates] = await Promise.all([
      api.list<Period>("periods"),
      api.list<Department>("departments"),
      api.list<Staff>("staff", { active: true }),
      api.list<Template>("templates"),
    ]);
    return { periods, departments: departments.sort((a, b) => a.sort - b.sort), staff, templates };
  });
  const [chosenPeriod, setPeriodId] = useState<string | null>(null);
  const periodId = chosenPeriod ?? (base.data ? defaultPeriodId(base.data.periods) : null);

  const per = useData(
    async () => {
      if (!periodId) return null;
      const [scores, logs] = await Promise.all([
        api.list<Score>("scores", { period_id: periodId }),
        api.list<EmailLog>("email_logs", { period_id: periodId }),
      ]);
      return { scores, logs };
    },
    [periodId],
  );

  const period = base.data?.periods.find((p) => p.id === periodId) ?? null;

  const stats = useMemo(() => {
    if (!base.data || !per.data || !period) return [];
    return base.data.departments.map((d) => {
      const staff = base.data!.staff.filter((s) => s.department_id === d.id);
      let ready = 0, missVal = 0, missKesan = 0, sent = 0;
      for (const s of staff) {
        const sc = per.data!.scores.find((x) => x.staff_id === s.id);
        const c = checkCompleteness(period, d, s, sc);
        if (c.ready) ready++;
        if (c.missingValues.length) missVal++;
        if (c.missingKesan.length) missKesan++;
        if (per.data!.logs.some((l) => l.staff_id === s.id && l.status !== "failed")) sent++;
      }
      const template = resolveTemplate(templateIdFor(period, d), base.data!.templates);
      return { d, total: staff.length, ready, missVal, missKesan, sent, template };
    });
  }, [base.data, per.data, period]);

  if (base.loading && !base.data) return <Loading />;
  if (base.error) return <ErrorBox>{base.error}</ErrorBox>;
  const { periods, departments, templates } = base.data!;

  if (!periods.length || !departments.length || !templates.length) {
    return (
      <>
        <PageHeader title="Selamat datang 👋" desc="Ikuti langkah berikut untuk mulai membuat raport otomatis." />
        <div className="grid gap-4 md:grid-cols-3">
          <Step n={1} done={!!periods.length} title="Buat periode" href="/periode" desc="Mis. Kuartal 1 2026. Atur atribut, bobot, kesan pesan & kata pengantar." />
          <Step n={2} done={!!templates.length} title="Buat template raport" href="/template" desc="Import PPTX lama atau upload gambar background per slide." />
          <Step n={3} done={!!departments.length} title="Tambah departemen" href="/departemen" desc="Pilih template & atribut keahlian, lalu import nilai via CSV." />
        </div>
      </>
    );
  }

  const totals = stats.reduce(
    (a, s) => ({ total: a.total + s.total, ready: a.ready + s.ready, sent: a.sent + s.sent }),
    { total: 0, ready: 0, sent: 0 },
  );

  return (
    <>
      <PageHeader
        title="Dashboard"
        desc="Cek kelengkapan nilai & kesan pesan, lalu preview dan kirim raport per departemen."
        actions={<PeriodPicker periods={periods} value={periodId} onChange={setPeriodId} />}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Total staff" value={totals.total} />
        <Stat label="Data lengkap (siap kirim)" value={`${totals.ready} / ${totals.total}`} />
        <Stat label="Raport terkirim" value={`${totals.sent} / ${totals.total}`} />
      </div>
      {per.loading && !per.data ? (
        <Loading />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {stats.map(({ d, total, ready, missVal, missKesan, sent, template }) => (
            <Link key={d.id} href={`/p/${periodId}/d/${d.id}`} className="card group p-5 transition hover:border-brand-300 hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold group-hover:text-brand-700">{d.name}</div>
                  <div className="text-xs text-zinc-500">{total} staff · {template ? template.name : "⚠ belum ada template"}</div>
                </div>
                {total === 0 ? (
                  <Badge>Belum ada staff</Badge>
                ) : sent === total ? (
                  <Badge tone="green">Terkirim semua</Badge>
                ) : ready === total ? (
                  <Badge tone="brand">Siap kirim</Badge>
                ) : (
                  <Badge tone="amber">Belum lengkap</Badge>
                )}
              </div>
              <div className="mt-4 space-y-3 text-xs">
                <div>
                  <div className="mb-1 flex justify-between text-zinc-600"><span>Data lengkap</span><span>{ready}/{total}</span></div>
                  <Progress value={total ? ready / total : 0} />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-zinc-600"><span>Terkirim</span><span>{sent}/{total}</span></div>
                  <Progress value={total ? sent / total : 0} tone="green" />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {missVal > 0 && <Badge tone="red">{missVal} nilai kosong</Badge>}
                {missKesan > 0 && <Badge tone="red">{missKesan} kesan pesan kosong</Badge>}
                {!template && <Badge tone="red">Template belum dipilih</Badge>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="card p-5">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}

function Step({ n, title, desc, href, done }: { n: number; title: string; desc: string; href: string; done: boolean }) {
  return (
    <Link href={href} className={`card p-5 transition hover:shadow-md ${done ? "opacity-60" : ""}`}>
      <div className={`mb-3 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${done ? "bg-emerald-100 text-emerald-700" : "bg-brand-100 text-brand-700"}`}>
        {done ? "✓" : n}
      </div>
      <div className="font-semibold">{title}</div>
      <p className="mt-1 text-sm text-zinc-500">{desc}</p>
    </Link>
  );
}

