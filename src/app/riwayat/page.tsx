"use client";
import { useMemo, useState } from "react";
import { api, useData } from "@/lib/client/api";
import { computeScore } from "@/lib/scoring";
import type { Department, EmailLog, Period, Score, Staff } from "@/lib/types";
import { fmtNum, norm } from "@/lib/util";
import { Badge, Empty, ErrorBox, Loading, PageHeader } from "@/components/ui";
import { sortPeriods } from "@/components/PeriodPicker";

export default function HistoryPage() {
  const { data, error, loading } = useData(async () => {
    const [periods, departments, staff, scores, logs] = await Promise.all([
      api.list<Period>("periods"),
      api.list<Department>("departments"),
      api.list<Staff>("staff"),
      api.list<Score>("scores"),
      api.list<EmailLog>("email_logs"),
    ]);
    return { periods: sortPeriods(periods).reverse(), departments, staff, scores, logs };
  });
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");

  const rows = useMemo(() => {
    if (!data) return [];
    return data.staff
      .filter((s) => (!dept || s.department_id === dept) && (!q || norm(s.name).includes(norm(q))))
      .filter((s) => data.scores.some((x) => x.staff_id === s.id))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((s) => ({
        s,
        cells: data.periods.map((p) => {
          const sc = data.scores.find((x) => x.staff_id === s.id && x.period_id === p.id);
          if (!sc) return null;
          const d = data.departments.find((x) => x.id === sc.department_id) ?? null;
          const total = computeScore(p.config, d, sc.nilai).total;
          const sent = data.logs.some((l) => l.staff_id === s.id && l.period_id === p.id && l.status !== "failed");
          return { total, sent };
        }),
      }));
  }, [data, q, dept]);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return null;

  return (
    <>
      <PageHeader title="Riwayat" desc="Nilai akhir (berbobot) setiap staff di semua periode, beserta status pengiriman raport." />
      <div className="mb-4 flex flex-wrap gap-2">
        <input className="input w-64" placeholder="Cari nama staff…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-56" value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">Semua departemen</option>
          {data.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>
      {!rows.length ? (
        <Empty>Belum ada data nilai.</Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-xs text-zinc-500">
              <tr>
                <th className="px-4 py-2 text-left">Nama</th>
                <th className="px-4 py-2 text-left">Departemen</th>
                {data.periods.map((p) => <th key={p.id} className="px-4 py-2 text-center whitespace-nowrap">{p.name}</th>)}
                <th className="px-4 py-2 text-center">Tren</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {rows.map(({ s, cells }) => {
                const vals = cells.map((c) => c?.total).filter((v): v is number => typeof v === "number");
                const trend = vals.length >= 2 ? vals[vals.length - 1] - vals[vals.length - 2] : null;
                return (
                  <tr key={s.id}>
                    <td className="px-4 py-2 font-medium">{s.name} {!s.active && <Badge>nonaktif</Badge>}</td>
                    <td className="px-4 py-2 text-zinc-500">{data.departments.find((d) => d.id === s.department_id)?.name}</td>
                    {cells.map((c, i) => (
                      <td key={i} className="px-4 py-2 text-center">
                        {c ? (
                          <span className={c.sent ? "" : "text-zinc-400"} title={c.sent ? "Raport terkirim" : "Belum dikirim"}>
                            {fmtNum(c.total)}{c.sent && <span className="ml-1 text-xs text-sky-600">✉</span>}
                          </span>
                        ) : <span className="text-zinc-300">–</span>}
                      </td>
                    ))}
                    <td className="px-4 py-2 text-center">
                      {trend === null ? "" : <span className={trend >= 0 ? "text-emerald-600" : "text-red-600"}>{trend >= 0 ? "▲" : "▼"} {fmtNum(Math.abs(trend))}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
