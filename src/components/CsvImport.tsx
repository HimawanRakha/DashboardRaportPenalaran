"use client";
import Papa from "papaparse";
import { useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { allAttributes } from "@/lib/scoring";
import type { Attribute, Department, Period, Staff } from "@/lib/types";
import { norm, parseNum, uniqueKey } from "@/lib/util";
import { Badge, Modal, toast } from "./ui";

type Target = "" | "nama" | "email" | `attr:${string}` | `kesan:${string}` | `new:${string}`;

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
  return { headers, groups, data: rows.slice(start), nameCol };
}

function guess(h: string, group: string, attrs: Attribute[], period: Period): Target {
  const n = norm(h);
  if (!n) return "";
  if (["nama", "namalengkap", "name"].includes(n)) return "nama";
  if (n.includes("email")) return "email";
  for (const k of period.config.kesanTypes) {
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
  const attrs = allAttributes(period.config, dept);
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
        setMap(h.headers.map((x, i) => guess(x, h.groups[i], attrs, period)));
      },
      error: (err) => toast(err.message, "err"),
    });
  };

  const downloadTemplate = () => {
    const header = ["Nama", "Email", ...attrs.map((a) => a.name), ...period.config.kesanTypes.map((k) => `Kesan Pesan ${k.label}`)];
    const rows = staff.filter((s) => s.active).map((s) => [s.name, s.email, ...attrs.map(() => ""), ...period.config.kesanTypes.map(() => "")]);
    const csv = "\uFEFF" + Papa.unparse([header, ...rows]);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `Template_Nilai_${dept.name}_${period.name}.csv`.replace(/\s+/g, "_");
    a.click();
  };

  const mapped = new Set(map);
  const missingAttrs = attrs.filter((a) => !mapped.has(`attr:${a.key}`));
  const nameIdx = map.indexOf("nama");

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
      const res = await api.post<{ created: number; updated: number }>("/api/scores/import", {
        period_id: period.id,
        department_id: dept.id,
        rows,
      });
      toast(`Import selesai: ${res.updated} staff diperbarui, ${res.created} staff baru`);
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
              {parsed.data.length} baris ditemukan. Cek pencocokan kolom di bawah. Sel kosong di CSV <b>tidak menghapus</b> data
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
                  {parsed.headers.map((h, i) => (
                    <tr key={i} className={map[i] ? "" : "text-zinc-400"}>
                      <td className="px-3 py-1.5 font-medium">{h || <i>(tanpa judul)</i>}</td>
                      <td className="max-w-56 truncate px-3 py-1.5 text-xs">{parsed.data[0]?.[i]}</td>
                      <td className="px-3 py-1.5">
                        <select
                          className="input py-1 text-xs"
                          value={map[i]}
                          onChange={(e) => setMap(map.map((m, j) => (j === i ? (e.target.value as Target) : m)))}
                        >
                          <option value="">— abaikan —</option>
                          <option value="nama">Nama</option>
                          <option value="email">Email</option>
                          <optgroup label="Nilai atribut">
                            {attrs.map((a) => (
                              <option key={a.key} value={`attr:${a.key}`}>{a.aspectName} · {a.name}</option>
                            ))}
                          </optgroup>
                          <optgroup label="Kesan pesan">
                            {period.config.kesanTypes.map((k) => (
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
    </>
  );
}
