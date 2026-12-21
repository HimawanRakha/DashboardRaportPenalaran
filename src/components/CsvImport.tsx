"use client";
import Papa from "papaparse";
import { useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { allAttributes, kesanFor } from "@/lib/scoring";
import type { Attribute, Department, KesanType, Period, Staff } from "@/lib/types";
import { norm, parseNum, uniqueKey } from "@/lib/util";
import { Badge, Modal, toast } from "./ui";

type Target = "" | "auto" | "nama" | "email" | `attr:${string}` | `kesan:${string}` | `new:${string}`;

/** Cari baris judul (berisi "NAMA"). Jika baris berikutnya sub-judul (format Excel 2 baris), gabungkan. */
function detectHeader(rows: string[][]) {
  const hi = rows.slice(0, 10).findIndex((r) => r.some((c) => ["nama", "namalengkap", "name"].includes(norm(c))));
  if (hi < 0) return null;
  const head = rows[hi];
  const nameCol = head.findIndex((c) => ["nama", "namalengkap", "name"].includes(norm(c)));
  let headers = head.map((c) => String(c ?? "").trim());
  let start = hi + 1;
  let groups: string[] = headers.map(() => "");
  const next = rows[hi + 1];
  if (next && !String(next[nameCol] ?? "").trim()) {
    const texty = next.filter((c) => String(c).trim() && parseNum(c) === null).length;
    if (texty >= 2) {
      // judul grup (merged cell) berlaku sampai judul grup berikutnya
      let g = "";
      groups = headers.map((h) => (g = h || g));
      headers = headers.map((h, i) => String(next[i] ?? "").trim() || h);
      start = hi + 2;
    }
  }
  // buang baris kosong / baris tanpa nama (mis. sisa baris di Google Sheets)
  const data = rows.slice(start).filter((r) => {
    const name = String(r[nameCol] ?? "").trim();
    return name && !/^\d+([.,]\d+)?$/.test(name);
  });
  return { headers, groups, data, nameCol };
}

function guess(h: string, group: string, attrs: Attribute[], period: Period, kesanTypes: KesanType[]): Target {
  const n = norm(h);
  if (!n) return "";
  if (["nama", "namalengkap", "name"].includes(n)) return "nama";
  if (n.includes("email")) return "email";
  for (const k of kesanTypes) {
    if (n === norm(k.label) || (n.includes("kesan") && n.includes(norm(k.label)))) return `kesan:${k.key}`;
  }
  const exact = attrs.find((a) => norm(a.name) === n);
  if (exact) return `attr:${exact.key}`;
  const loose = attrs.find((a) => {
    const an = norm(a.name);
    return (n.length >= 6 && an.startsWith(n)) || (an.length >= 6 && n.startsWith(an));
  });
  if (loose) return `attr:${loose.key}`;
  // kolom di bawah judul grup aspek per-departemen (mis. KEAHLIAN BIRO / DEPARTEMEN) -> atribut keahlian baru
  const g = norm(group);
  const deptAspect = period.config.aspects.find((a) => {
    const first = norm(a.name.split(/\s+/)[0]);
    return a.perDepartment && g && (g === norm(a.name) || (first.length >= 5 && g.startsWith(first)));
  });
  if (deptAspect && n !== g && !period.config.aspects.some((a) => norm(a.name) === n)) return `new:${h}`;
  // kolom rata-rata aspek / total dari Excel: dihitung ulang otomatis oleh dashboard
  if (period.config.aspects.some((a) => norm(a.name) === n) || n.startsWith("total")) return "auto";
  return "";
}

export function CsvImport({
  period,
  dept,
  staff,
  onDone,
}: {
  period: Period;
  dept: Department;
  staff: Staff[];
  onDone: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<{ headers: string[]; data: string[][]; fileName: string } | null>(null);
  const [map, setMap] = useState<Target[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [showUnused, setShowUnused] = useState(false);
  const attrs = allAttributes(period.config, dept);
  const kesanList = kesanFor(period.config, dept);
  const hasDeptAspect = period.config.aspects.some((a) => a.perDepartment);

  const onFile = (f: File) => {
    Papa.parse<string[]>(f, {
      skipEmptyLines: true,
      complete: (res) => {
        const h = detectHeader(res.data);
        if (!h) {
          toast('Kolom "Nama" tidak ditemukan di CSV', "err");
          return;
        }
        setParsed({ headers: h.headers, data: h.data, fileName: f.name });
        setMap(h.headers.map((x, i) => guess(x, h.groups[i], attrs, period, kesanList)));
        setShowUnused(false);
      },
      error: (err) => toast(err.message, "err"),
    });
  };

  const downloadTemplate = () => {
    const header = ["Nama", "Email", ...attrs.map((a) => a.name), ...kesanList.map((k) => `Kesan Pesan ${k.label}`)];
    const rows = staff.filter((s) => s.active).map((s) => [s.name, s.email, ...attrs.map(() => ""), ...kesanList.map(() => "")]);
    const csv = "\uFEFF" + Papa.unparse([header, ...rows]);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `Template_Nilai_${dept.name}_${period.name}.csv`.replace(/\s+/g, "_");
    a.click();
  };

  const mapped = new Set(map);
  const missingAttrs = attrs.filter((a) => !mapped.has(`attr:${a.key}`));
  const nameIdx = map.indexOf("nama");
  const unusedCount = map.filter((t) => !t || t === "auto").length;

  const commit = async () => {
    if (!parsed || nameIdx < 0) return;
    setBusy(true);
    try {
      // atribut keahlian baru dari kolom CSV
      const finalMap = [...map];
      const newAttrs: Attribute[] = [];
      const used = new Set(dept.attributes.map((a) => a.key));
      finalMap.forEach((t, i) => {
        if (t.startsWith("new:")) {
          const name = parsed.headers[i];
          const key = uniqueKey("k " + name, used);
          newAttrs.push({ key, name });
          finalMap[i] = `attr:${key}`;
        }
      });
      if (newAttrs.length) await api.update("departments", dept.id, { attributes: [...dept.attributes, ...newAttrs] });

      const rows = parsed.data
        .map((r) => {
          const row = { name: String(r[nameIdx] ?? "").trim(), email: "", nilai: {} as Record<string, number>, kesan: {} as Record<string, string> };
          finalMap.forEach((t, i) => {
            const v = r[i];
            if (t === "email") row.email = String(v ?? "").trim();
            else if (t.startsWith("attr:")) {
              const n = parseNum(v);
              if (n !== null) row.nilai[t.slice(5)] = n;
            } else if (t.startsWith("kesan:")) row.kesan[t.slice(6)] = String(v ?? "").trim();
          });
          return row;
        })
        .filter((r) => r.name && !/^\d+([.,]\d+)?$/.test(r.name));
      const res = await api.post<Omit<ImportResult, "emptyCols">>("/api/scores/import", {
        period_id: period.id,
        department_id: dept.id,
        rows,
      });
      // kolom yang kosong di CSV (data lama tetap dipakai)
      const emptyCols = finalMap
        .map((t, i) => {
          if (!t.startsWith("attr:") && !t.startsWith("kesan:")) return null;
          const empty = parsed.data.filter((r) => !String(r[i] ?? "").trim()).length;
          return empty ? { col: parsed.headers[i], empty } : null;
        })
        .filter((x): x is { col: string; empty: number } => !!x);
      setResult({ ...res, emptyCols });
      setParsed(null);
      onDone();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button className="btn-secondary" onClick={downloadTemplate}>⬇ Template CSV</button>
      <button className="btn-primary" onClick={() => fileRef.current?.click()}>⬆ Import CSV</button>
      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onFile(f);
        }}
      />
      <Modal open={!!parsed} onClose={() => setParsed(null)} title={`Import ${parsed?.fileName ?? ""}`} wide>
        {parsed && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600">
              {parsed.data.length} staff ditemukan. Cek pencocokan kolom di bawah. Sel kosong di CSV <b>tidak menghapus</b> data
              yang sudah ada, jadi nilai & kesan pesan boleh di-import dari file terpisah.
            </p>
            {missingAttrs.length > 0 && (
              <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Atribut belum ada kolomnya: {missingAttrs.map((a) => a.name).join(", ")}
              </div>
            )}
            <div className="max-h-[50vh] overflow-auto rounded-lg border border-zinc-200">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-zinc-50 text-left text-xs text-zinc-500">
                  <tr>
                    <th className="px-3 py-2">Kolom CSV</th>
                    <th className="px-3 py-2">Contoh isi</th>
                    <th className="px-3 py-2">Masuk ke</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {parsed.headers.map((h, i) => (showUnused || (map[i] && map[i] !== "auto")) && (
                    <tr key={i} className={map[i] && map[i] !== "auto" ? "" : "text-zinc-400"}>
                      <td className="px-3 py-1.5 font-medium">{h || <i>(tanpa judul)</i>}</td>
                      <td className="max-w-56 truncate px-3 py-1.5 text-xs">{parsed.data[0]?.[i]}</td>
                      <td className="px-3 py-1.5">
                        <select
                          className="input py-1 text-xs"
                          value={map[i]}
                          onChange={(e) => setMap(map.map((m, j) => (j === i ? (e.target.value as Target) : m)))}
                        >
                          <option value="">— abaikan —</option>
                          <option value="auto">— tidak dipakai: dihitung otomatis —</option>
                          <option value="nama">Nama</option>
                          <option value="email">Email</option>
                          <optgroup label="Nilai atribut">
                            {attrs.map((a) => (
                              <option key={a.key} value={`attr:${a.key}`}>{a.aspectName} · {a.name}</option>
                            ))}
                          </optgroup>
                          <optgroup label="Kesan pesan">
                            {kesanList.map((k) => (
                              <option key={k.key} value={`kesan:${k.key}`}>Kesan pesan {k.label}</option>
                            ))}
                          </optgroup>
                          {hasDeptAspect && h && (
                            <option value={`new:${h}`}>+ Jadikan atribut keahlian baru &quot;{h}&quot;</option>
                          )}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {unusedCount > 0 && (
              <button className="text-xs text-zinc-500 hover:text-brand-700 hover:underline" onClick={() => setShowUnused(!showUnused)}>
                {showUnused
                  ? "Sembunyikan kolom yang tidak dipakai"
                  : `${unusedCount} kolom lain tidak dipakai (mis. No, total & rata-rata aspek yang dihitung otomatis) · tampilkan`}
              </button>
            )}
            <div className="flex items-center justify-between">
              <div>{nameIdx < 0 ? <Badge tone="red">Pilih kolom Nama dulu</Badge> : <Badge tone="green">{parsed.data.length} baris siap di-import</Badge>}</div>
              <div className="flex gap-2">
                <button className="btn-secondary" onClick={() => setParsed(null)}>Batal</button>
                <button className="btn-primary" disabled={busy || nameIdx < 0} onClick={commit}>
                  {busy ? "Mengimport…" : "Import"}
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={!!result} onClose={() => setResult(null)} title="Hasil import">
        {result && (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge tone="green">{result.nilaiChanged} nilai berubah</Badge>
              <Badge tone="green">{result.kesanChanged} kesan pesan berubah</Badge>
              {result.created > 0 && <Badge tone="brand">{result.created} staff baru</Badge>}
            </div>
            {result.changedStaff.length > 0 && (
              <p>
                <b>Diperbarui ({result.changedStaff.length}):</b> {result.changedStaff.join(", ")}
              </p>
            )}
            {result.unchangedStaff.length > 0 && (
              <p className="text-zinc-500">
                <b>Tidak ada perubahan ({result.unchangedStaff.length}):</b> {result.unchangedStaff.join(", ")}. Isi CSV sama dengan yang sudah
                tersimpan. Kalau Google Sheets sudah diubah, download ulang CSV-nya dulu (File → Download → CSV).
              </p>
            )}
            {result.emptyCols.length > 0 && (
              <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <b>Kolom kosong di CSV</b> (data lama tetap dipakai, tidak dihapus):
                <ul className="mt-1 list-disc pl-4">
                  {result.emptyCols.map((c) => (
                    <li key={c.col}>
                      {c.col}: kosong untuk {c.empty} staff
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex justify-end">
              <button className="btn-primary" onClick={() => setResult(null)}>OK</button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

type ImportResult = {
  created: number;
  updated: number;
  nilaiChanged: number;
  kesanChanged: number;
  changedStaff: string[];
  unchangedStaff: string[];
  emptyCols: { col: string; empty: number }[];
};
