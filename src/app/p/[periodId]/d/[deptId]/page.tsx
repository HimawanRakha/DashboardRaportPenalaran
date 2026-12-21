"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { api, useData } from "@/lib/client/api";
import { allAttributes, aspectsFor, checkCompleteness, computeScore, kesanFor, kesanRequired } from "@/lib/scoring";
import type { Department, EmailLog, Period, Score, Staff, Template } from "@/lib/types";
import { fileUrl, fmtNum, parseNum, resolveTemplate, templateIdFor } from "@/lib/util";
import { CsvImport } from "@/components/CsvImport";
import { RaportPreview } from "@/components/RaportPreview";
import { Badge, Empty, ErrorBox, Loading, Modal, PageHeader, Progress, toast } from "@/components/ui";

type Tab = "nilai" | "kirim" | "log";
type SendResult = { staff: Staff; ok: boolean; msg: string };

export default function DeptPeriodPage() {
  const { periodId, deptId } = useParams<{ periodId: string; deptId: string }>();
  const { data, error, loading, reload, setData } = useData(async () => {
    const [period, dept, staff, scores, logs] = await Promise.all([
      api.one<Period>("periods", periodId),
      api.one<Department>("departments", deptId),
      api.list<Staff>("staff", { department_id: deptId }),
      api.list<Score>("scores", { period_id: periodId }),
      api.list<EmailLog>("email_logs", { period_id: periodId, department_id: deptId }),
    ]);
    const template = resolveTemplate(templateIdFor(period, dept), await api.list<Template>("templates")) ?? null;
    const deptScores = scores.filter((s) => s.department_id === deptId);
    const list = staff
      .filter((s) => s.active || deptScores.some((x) => x.staff_id === s.id))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { period, dept, staff: list, scores: deptScores, logs, template };
  }, [periodId, deptId]);

  const [tab, setTab] = useState<Tab>("nilai");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [kesanEdit, setKesanEdit] = useState<{ staff: Staff; key: string; label: string; text: string } | null>(null);
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const [sending, setSending] = useState<{ total: number; results: SendResult[]; current?: string } | null>(null);
  const [zipping, setZipping] = useState<string | null>(null);

  const rows = useMemo(() => {
    if (!data) return [];
    return data.staff.map((s) => {
      const score = data.scores.find((x) => x.staff_id === s.id);
      const c = checkCompleteness(data.period, data.dept, s, score);
      const res = computeScore(data.period.config, data.dept, score?.nilai);
      const sent = data.logs.filter((l) => l.staff_id === s.id && l.status !== "failed").sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      return { s, score, c, res, sent };
    });
  }, [data]);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return null;
  const { period, dept, template } = data;
  const attrs = allAttributes(period.config, dept);

  const saveScore = async (staff: Staff, patch: { nilai?: Record<string, number | null>; kesan?: Record<string, string> }) => {
    try {
      const updated = await api.put<Score>("/api/scores", { period_id: period.id, staff_id: staff.id, ...patch });
      setData((d) => d && { ...d, scores: [...d.scores.filter((x) => x.staff_id !== staff.id), updated] });
    } catch (e) {
      toast((e as Error).message, "err");
    }
  };

  const sendMany = async (targets: Staff[]) => {
    if (!targets.length) return;
    setSending({ total: targets.length, results: [] });
    for (const s of targets) {
      setSending((x) => x && { ...x, current: s.name });
      try {
        const log = await api.post<EmailLog>("/api/send", { period_id: period.id, staff_id: s.id });
        setSending((x) => x && { ...x, results: [...x.results, { staff: s, ok: true, msg: log.status === "simulated" ? "simulasi (SMTP belum diatur)" : `terkirim ke ${log.recipient}` }] });
      } catch (e) {
        setSending((x) => x && { ...x, results: [...x.results, { staff: s, ok: false, msg: (e as Error).message }] });
      }
    }
    setSending((x) => x && { ...x, current: undefined });
    reload();
  };

  const downloadZip = async () => {
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    const list = rows.filter((r) => r.c.ready);
    for (const [i, r] of list.entries()) {
      setZipping(`${i + 1}/${list.length} ${r.s.name}`);
      const res = await fetch(`/api/raport?period=${period.id}&staff=${r.s.id}`);
      if (res.ok) zip.file(`Raport_${r.s.name}.pdf`, await res.blob());
    }
    setZipping("Membuat ZIP…");
    const blob = await zip.generateAsync({ type: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Raport_${dept.name}_${period.name}.zip`.replace(/\s+/g, "_");
    a.click();
    setZipping(null);
  };

  const ready = rows.filter((r) => r.c.ready);
  const unsentReady = ready.filter((r) => !r.sent);
  const shown = onlyMissing ? rows.filter((r) => !r.c.ready) : rows;
  const preview = previewIdx !== null ? rows[previewIdx] : null;

  return (
    <>
      <div className="mb-2 text-sm text-zinc-500">
        <Link href="/" className="hover:underline">Dashboard</Link> / {period.name}
      </div>
      <PageHeader
        title={dept.name}
        desc={
          <>
            {rows.length} staff · {ready.length} data lengkap · {rows.filter((r) => r.sent).length} terkirim · Template:{" "}
            {template ? <Link className="text-brand-700 hover:underline" href={`/template/${template.id}`}>{template.name}</Link> : <span className="text-red-600">belum ada template (buat di halaman Template)</span>}
          </>
        }
        actions={<CsvImport period={period} dept={dept} staff={data.staff} onDone={reload} />}
      />

      <div className="mb-4 flex gap-1 border-b border-zinc-200">
        {([["nilai", "1. Nilai & kelengkapan"], ["kirim", "2. Preview & kirim"], ["log", "Riwayat kirim"]] as [Tab, string][]).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-brand-600 text-brand-700" : "border-transparent text-zinc-500 hover:text-zinc-800"}`}
          >
            {l}
          </button>
        ))}
      </div>

      {tab === "nilai" && (
        <>
          {!attrs.length && <ErrorBox>Belum ada atribut penilaian. Atur di halaman Periode / Departemen.</ErrorBox>}
          {period.config.aspects.some((a) => a.perDepartment) && !dept.attributes.length && (
            <div className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Departemen ini belum punya atribut keahlian. Tambahkan di{" "}
              <Link className="underline" href={`/departemen/${dept.id}`}>halaman departemen</Link>, atau pilih &quot;Jadikan atribut keahlian baru&quot; saat import CSV.
            </div>
          )}
          <div className="mb-3 flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-zinc-600">
              <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
              Hanya tampilkan yang belum lengkap ({rows.length - ready.length})
            </label>
            <span className="text-xs text-zinc-400">Klik sel untuk mengedit langsung. Sel merah = kosong.</span>
          </div>
          {!rows.length ? (
            <Empty>Belum ada staff. Import CSV nilai — staff baru otomatis ditambahkan.</Empty>
          ) : (
            <div className="card overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-zinc-50 text-xs text-zinc-500">
                    <th rowSpan={2} className="sticky left-0 z-10 min-w-48 border-b border-zinc-200 bg-zinc-50 px-3 py-2 text-left">Nama</th>
                    {aspectsFor(period.config, dept).map((a) => {
                      const n = allAttributes({ ...period.config, deptWeights: undefined, aspects: [a] }, dept).length;
                      return n ? (
                        <th key={a.key} colSpan={n} className="border-b border-l border-zinc-200 px-2 py-1.5 text-center font-semibold">
                          {a.name} <span className="font-normal">({a.weight}%)</span>
                        </th>
                      ) : null;
                    })}
                    <th rowSpan={2} className="border-b border-l border-zinc-200 px-2 py-2">Total</th>
                    {kesanFor(period.config, dept).map((k) => (
                      <th key={k.key} rowSpan={2} className="min-w-40 border-b border-l border-zinc-200 px-2 py-2 text-left">Kesan {k.label}</th>
                    ))}
                    <th rowSpan={2} className="border-b border-l border-zinc-200 px-2 py-2">Status</th>
                  </tr>
                  <tr className="bg-zinc-50 text-[11px] text-zinc-500">
                    {attrs.map((a) => (
                      <th key={a.key} className="max-w-24 border-b border-l border-zinc-200 px-1.5 py-1.5 font-normal" title={a.name}>
                        <div className="line-clamp-2">{a.name}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map(({ s, score, c, res, sent }) => (
                    <tr key={s.id} className="border-b border-zinc-100 hover:bg-zinc-50/60">
                      <td className="sticky left-0 z-10 bg-white px-3 py-1.5">
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 shrink-0 overflow-hidden rounded-full bg-zinc-100">
                            {s.photo && <img src={fileUrl(s.photo)!} alt="" className="h-full w-full object-cover" />}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate font-medium">{s.name}</div>
                            {c.missingEmail && <div className="text-[11px] text-red-600">email kosong</div>}
                          </div>
                        </div>
                      </td>
                      {attrs.map((a) => (
                        <td key={a.key} className="border-l border-zinc-100 p-0">
                          <ScoreCell
                            value={score?.nilai?.[a.key] ?? null}
                            onSave={(v) => saveScore(s, { nilai: { [a.key]: v } })}
                          />
                        </td>
                      ))}
                      <td className="border-l border-zinc-100 px-2 text-center font-semibold">{fmtNum(res.total)}</td>
                      {kesanFor(period.config, dept).map((k) => {
                        const text = score?.kesan?.[k.key] ?? "";
                        return (
                          <td key={k.key} className="border-l border-zinc-100 p-0">
                            <button
                              className={`block h-full w-full max-w-56 px-2 py-1.5 text-left text-xs ${text ? "text-zinc-600" : kesanRequired(k, dept) ? "bg-red-50 text-red-600" : "text-zinc-400"}`}
                              onClick={() => setKesanEdit({ staff: s, key: k.key, label: k.label, text })}
                            >
                              <span className="line-clamp-2">{text || "kosong — klik untuk isi"}</span>
                            </button>
                          </td>
                        );
                      })}
                      <td className="border-l border-zinc-100 px-2 text-center whitespace-nowrap">
                        {sent ? <Badge tone="blue">Terkirim</Badge> : c.ready ? <Badge tone="green">Lengkap</Badge> : <Badge tone="red">{c.missingValues.length + c.missingKesan.length + (c.missingEmail ? 1 : 0)} kurang</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "kirim" && (
        <>
          <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="text-sm">
              <b>{unsentReady.length}</b> raport siap & belum dikirim · {rows.length - ready.length} belum lengkap (tidak akan dikirim)
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn-secondary" disabled={!ready.length || !!zipping || !template} onClick={downloadZip}>
                {zipping ?? "⬇ Download semua PDF (ZIP)"}
              </button>
              <button
                className="btn-primary"
                disabled={!unsentReady.length || !template}
                onClick={() => confirm(`Kirim raport ke ${unsentReady.length} staff ${dept.name}?`) && sendMany(unsentReady.map((r) => r.s))}
              >
                ✉ Kirim semua yang siap ({unsentReady.length})
              </button>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {rows.map((r, i) => (
              <div key={r.s.id} className="card flex items-center gap-3 p-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-zinc-100">
                  {r.s.photo && <img src={fileUrl(r.s.photo)!} alt="" className="h-full w-full object-cover" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{r.s.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {r.sent ? <Badge tone="blue">Terkirim</Badge> : r.c.ready ? <Badge tone="green">Siap</Badge> : <Badge tone="red">Belum lengkap</Badge>}
                    {r.c.missingPhoto && <Badge tone="amber">tanpa foto</Badge>}
                  </div>
                </div>
                <button className="btn-secondary px-2.5 py-1.5 text-xs" onClick={() => setPreviewIdx(i)}>Preview</button>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "log" && (
        <div className="card overflow-x-auto">
          {!data.logs.length ? (
            <div className="p-6"><Empty>Belum ada raport yang dikirim di periode ini.</Empty></div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 text-left text-xs text-zinc-500">
                <tr><th className="px-4 py-2">Waktu</th><th className="px-4 py-2">Staff</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {[...data.logs].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2 whitespace-nowrap text-zinc-500">{new Date(l.created_at).toLocaleString("id-ID")}</td>
                    <td className="px-4 py-2">{data.staff.find((s) => s.id === l.staff_id)?.name ?? "-"}</td>
                    <td className="px-4 py-2 text-zinc-500">{l.recipient}</td>
                    <td className="px-4 py-2">
                      {l.status === "sent" ? <Badge tone="green">Terkirim</Badge> : l.status === "simulated" ? <Badge tone="amber">Simulasi</Badge> : <Badge tone="red" >Gagal</Badge>}
                      {l.error && <div className="mt-1 text-xs text-red-600">{l.error}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <Modal open={!!kesanEdit} onClose={() => setKesanEdit(null)} title={`Kesan pesan ${kesanEdit?.label} — ${kesanEdit?.staff.name}`}>
        {kesanEdit && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveScore(kesanEdit.staff, { kesan: { [kesanEdit.key]: kesanEdit.text } });
              setKesanEdit(null);
            }}
          >
            <textarea className="input min-h-56" value={kesanEdit.text} onChange={(e) => setKesanEdit({ ...kesanEdit, text: e.target.value })} autoFocus />
            <div className="mt-2 text-right text-xs text-zinc-400">{kesanEdit.text.length} karakter</div>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setKesanEdit(null)}>Batal</button>
              <button className="btn-primary">Simpan</button>
            </div>
          </form>
        )}
      </Modal>

      <RaportPreview
        open={!!preview}
        onClose={() => setPreviewIdx(null)}
        period={period}
        dept={dept}
        staff={preview?.s ?? null}
        score={preview?.score}
        template={template}
        sentAt={preview?.sent?.created_at}
        onPrev={previewIdx ? () => setPreviewIdx(previewIdx - 1) : undefined}
        onNext={previewIdx !== null && previewIdx < rows.length - 1 ? () => setPreviewIdx(previewIdx + 1) : undefined}
        onSend={
          preview
            ? () => {
                const msg = preview.c.ready
                  ? `Kirim raport ke ${preview.s.email}?`
                  : `Data ${preview.s.name} belum lengkap. Tetap kirim?`;
                if (!confirm(msg)) return;
                setPreviewIdx(null);
                if (preview.c.ready) sendMany([preview.s]);
                else {
                  setSending({ total: 1, results: [] });
                  api
                    .post<EmailLog>("/api/send", { period_id: period.id, staff_id: preview.s.id, force: true })
                    .then(() => setSending({ total: 1, results: [{ staff: preview.s, ok: true, msg: "terkirim" }] }))
                    .catch((e) => setSending({ total: 1, results: [{ staff: preview.s, ok: false, msg: e.message }] }))
                    .finally(reload);
                }
              }
            : undefined
        }
      />

      <Modal open={!!sending} onClose={() => sending && !sending.current && sending.results.length === sending.total && setSending(null)} title="Mengirim raport">
        {sending && (
          <div className="space-y-3">
            <Progress value={sending.results.length / sending.total} />
            <p className="text-sm">
              {sending.results.length} / {sending.total} selesai
              {sending.current && <span className="text-zinc-500"> — membuat & mengirim raport {sending.current}…</span>}
            </p>
            <ul className="max-h-72 space-y-1 overflow-y-auto text-sm">
              {sending.results.map((r) => (
                <li key={r.staff.id} className={r.ok ? "text-emerald-700" : "text-red-600"}>
                  {r.ok ? "✓" : "✕"} {r.staff.name}: {r.msg}
                </li>
              ))}
            </ul>
            {sending.results.length === sending.total && (
              <div className="flex justify-end"><button className="btn-primary" onClick={() => setSending(null)}>Tutup</button></div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}

function ScoreCell({ value, onSave }: { value: number | null; onSave: (v: number | null) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === null ? "" : String(value));
  return (
    <input
      className={`w-14 px-1.5 py-1.5 text-center text-sm outline-none focus:bg-brand-50 ${value === null && draft === null ? "bg-red-100" : "bg-transparent"}`}
      value={shown}
      inputMode="decimal"
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      onBlur={() => {
        if (draft === null) return;
        const n = parseNum(draft);
        setDraft(null);
        if (n !== value) onSave(n);
      }}
    />
  );
}
