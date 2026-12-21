"use client";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api, useData } from "@/lib/client/api";
import type { Aspect, Department, KesanType, Period, PeriodKind, Template } from "@/lib/types";
import { PERIOD_KIND_LABEL, uniqueKey } from "@/lib/util";
import { AttributeList } from "@/components/AttributeList";
import { ImageUpload } from "@/components/ImageUpload";
import { Badge, ErrorBox, Loading, PageHeader, toast } from "@/components/ui";

export default function PeriodSettingsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error, loading } = useData(() => api.one<Period>("periods", id), [id]);
  const depts = useData(() => api.list<Department>("departments"), []);
  const tpls = useData(() => api.list<Template>("templates"), []);
  const [draft, setP] = useState<Period | null>(null);
  const p = draft ?? data;
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const set = (patch: Partial<Period>) => {
    setP((x) => {
      const base = x ?? data;
      return base ? { ...base, ...patch } : base;
    });
    setDirty(true);
  };
  const setAspects = (aspects: Aspect[]) => set({ config: { ...p!.config, aspects } });
  const setKesan = (kesanTypes: KesanType[]) => set({ config: { ...p!.config, kesanTypes } });
  const setTemplateMap = (key: string, value: string) => {
    const next = { ...(p!.config.templateMap ?? {}) };
    if (value) next[key] = value;
    else delete next[key];
    set({ config: { ...p!.config, templateMap: next } });
  };
  const setDeptWeights = (deptWeights: Record<string, Record<string, number>>) => set({ config: { ...p!.config, deptWeights } });

  const usedKeys = useMemo(
    () => new Set(p?.config.aspects.flatMap((a) => a.attributes.map((x) => x.key)) ?? []),
    [p],
  );
  const totalWeight = p?.config.aspects.reduce((s, a) => s + (Number(a.weight) || 0), 0) ?? 0;

  if (loading && !p) return <Loading />;
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!p) return null;

  const save = async () => {
    setSaving(true);
    try {
      const { id: _id, created_at: _c, ...rest } = p;
      void _id; void _c;
      await api.update("periods", p.id, rest);
      setDirty(false);
      toast("Pengaturan periode disimpan");
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title={<span className="flex items-center gap-2">{p.name} {p.is_active && <Badge tone="green">Aktif</Badge>}</span>}
        desc="Pengaturan ini hanya berlaku untuk periode ini — periode lain (riwayat) tidak berubah."
        actions={
          <>
            <button
              className="btn-danger"
              onClick={async () => {
                if (!confirm(`Hapus periode "${p.name}" beserta SEMUA nilai & riwayat kirimnya? Tindakan ini tidak bisa dibatalkan.`)) return;
                await api.remove("periods", p.id);
                toast("Periode dihapus");
                router.push("/periode");
              }}
            >
              Hapus
            </button>
            <button className="btn-primary" disabled={!dirty || saving} onClick={save}>
              {saving ? "Menyimpan…" : dirty ? "Simpan perubahan" : "Tersimpan"}
            </button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-5">
            <h2 className="mb-4 font-semibold">Info periode</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <label className="label">Nama periode (muncul di raport & email)</label>
                <input className="input" value={p.name} onChange={(e) => set({ name: e.target.value })} />
              </div>
              <div>
                <label className="label">Jenis</label>
                <select className="input" value={p.kind} onChange={(e) => set({ kind: e.target.value as PeriodKind })}>
                  {Object.entries(PERIOD_KIND_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Tahun kepengurusan</label>
                <input className="input" value={p.year} onChange={(e) => set({ year: e.target.value })} />
              </div>
              <label className="flex items-end gap-2 pb-2 text-sm">
                <input type="checkbox" checked={p.is_active} onChange={(e) => set({ is_active: e.target.checked })} />
                Periode aktif
              </label>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-1 font-semibold">Template raport periode ini</h2>
            <p className="mb-4 text-xs text-zinc-500">
              Mis. untuk periode Final pilih &quot;Template Raport FINAL&quot;. Kalau dibiarkan, tiap departemen memakai template yang dipilih di
              halaman Departemen.
            </p>
            <div className="mb-3 max-w-md">
              <label className="label">Semua departemen</label>
              <select className="input" value={p.config.templateMap?.["*"] ?? ""} onChange={(e) => setTemplateMap("*", e.target.value)}>
                <option value="">Ikuti pengaturan departemen</option>
                {tpls.data?.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <details className="text-sm" open={Object.keys(p.config.templateMap ?? {}).some((k) => k !== "*")}>
              <summary className="cursor-pointer text-xs text-zinc-500 hover:text-brand-700">Pengecualian per departemen (mis. Atlet BSO)</summary>
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {[...(depts.data ?? [])]
                  .sort((a, b) => a.sort - b.sort)
                  .map((d) => (
                    <div key={d.id} className="flex items-center gap-2">
                      <span className="w-40 shrink-0 truncate text-xs">{d.name}</span>
                      <select className="input py-1 text-xs" value={p.config.templateMap?.[d.id] ?? ""} onChange={(e) => setTemplateMap(d.id, e.target.value)}>
                        <option value="">Sama seperti di atas</option>
                        {tpls.data?.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
              </div>
            </details>
          </section>

          <section className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Aspek, bobot & atribut penilaian</h2>
              <Badge tone={totalWeight === 100 ? "green" : "red"}>Total bobot {totalWeight}%</Badge>
            </div>
            <div className="space-y-4">
              {p.config.aspects.map((a, i) => (
                <div key={a.key} className="rounded-lg border border-zinc-200 p-4">
                  <div className="mb-3 flex flex-wrap items-end gap-3">
                    <div className="min-w-48 flex-1">
                      <label className="label">Nama aspek</label>
                      <input
                        className="input"
                        value={a.name}
                        onChange={(e) => setAspects(p.config.aspects.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                      />
                    </div>
                    <div className="w-24">
                      <label className="label">Bobot (%)</label>
                      <input
                        type="number"
                        className="input"
                        value={a.weight}
                        onChange={(e) => setAspects(p.config.aspects.map((x, j) => (j === i ? { ...x, weight: Number(e.target.value) } : x)))}
                      />
                    </div>
                    <label className="flex items-center gap-2 pb-2 text-sm" title="Atribut diatur di masing-masing departemen">
                      <input
                        type="checkbox"
                        checked={a.perDepartment}
                        onChange={(e) => setAspects(p.config.aspects.map((x, j) => (j === i ? { ...x, perDepartment: e.target.checked } : x)))}
                      />
                      Atribut beda per departemen
                    </label>
                    <button
                      className="btn-ghost text-red-500"
                      onClick={() => confirm(`Hapus aspek ${a.name}?`) && setAspects(p.config.aspects.filter((_, j) => j !== i))}
                    >
                      Hapus aspek
                    </button>
                  </div>
                  {a.perDepartment ? (
                    <p className="rounded-md bg-zinc-50 px-3 py-2 text-xs text-zinc-500">
                      Atribut aspek ini diatur di halaman <b>Departemen</b> (mis. keahlian tiap biro/departemen berbeda).
                    </p>
                  ) : (
                    <AttributeList
                      items={a.attributes}
                      usedKeys={usedKeys}
                      onChange={(attributes) => setAspects(p.config.aspects.map((x, j) => (j === i ? { ...x, attributes } : x)))}
                    />
                  )}
                </div>
              ))}
              <button
                className="btn-secondary"
                onClick={() => {
                  const name = prompt("Nama aspek baru (mis. KEPEMIMPINAN)");
                  if (!name?.trim()) return;
                  const used = new Set(p.config.aspects.map((x) => x.key));
                  setAspects([...p.config.aspects, { key: uniqueKey(name, used), name: name.trim().toUpperCase(), weight: 0, perDepartment: false, attributes: [] }]);
                }}
              >
                + Tambah aspek
              </button>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-1 font-semibold">Bobot khusus per departemen</h2>
            <p className="mb-4 text-xs text-zinc-500">
              Untuk departemen yang dinilai dengan aspek berbeda (mis. Atlet BSO hanya PRESTATIF &amp; KEAHLIAN). Bobot 0 = aspek itu tidak
              dinilai di departemen tersebut. Departemen yang tidak ada di sini memakai bobot umum di atas.
            </p>
            <div className="space-y-3">
              {Object.entries(p.config.deptWeights ?? {}).map(([deptId, w]) => {
                const dept = depts.data?.find((d) => d.id === deptId);
                const sum = p.config.aspects.reduce((s, a) => s + (Number(w[a.key]) || 0), 0);
                return (
                  <div key={deptId} className="rounded-lg border border-zinc-200 p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="font-medium">{dept?.name ?? "(departemen terhapus)"}</span>
                      <span className="flex items-center gap-2">
                        <Badge tone={sum === 100 ? "green" : "red"}>Total {sum}%</Badge>
                        <button
                          className="btn-ghost px-2 text-red-500"
                          onClick={() => {
                            const next = { ...(p.config.deptWeights ?? {}) };
                            delete next[deptId];
                            setDeptWeights(next);
                          }}
                        >
                          Hapus
                        </button>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {p.config.aspects.map((a) => (
                        <div key={a.key} className="w-40">
                          <label className="label">{a.name} (%)</label>
                          <input
                            type="number"
                            className="input"
                            value={w[a.key] ?? 0}
                            onChange={(e) =>
                              setDeptWeights({ ...(p.config.deptWeights ?? {}), [deptId]: { ...w, [a.key]: Number(e.target.value) } })
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
              <select
                className="input max-w-sm"
                value=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  const init = Object.fromEntries(p.config.aspects.map((a) => [a.key, a.weight]));
                  setDeptWeights({ ...(p.config.deptWeights ?? {}), [e.target.value]: init });
                }}
              >
                <option value="">+ Atur bobot khusus untuk departemen…</option>
                {depts.data
                  ?.filter((d) => !p.config.deptWeights?.[d.id])
                  .sort((a, b) => a.sort - b.sort)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-1 font-semibold">Jenis kesan pesan</h2>
            <p className="mb-4 text-xs text-zinc-500">Kolom CSV untuk kesan pesan dicocokkan dengan label ini (mis. kolom &quot;Kesan Pesan Staff Ahli&quot;).</p>
            <div className="space-y-2">
              {p.config.kesanTypes.map((k, i) => (
                <div key={k.key}>
                <div className="flex items-center gap-3">
                  <input
                    className="input py-1.5"
                    value={k.label}
                    onChange={(e) => setKesan(p.config.kesanTypes.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                  />
                  <code className="shrink-0 text-xs text-zinc-400">{`{{kesan.${k.key}}}`}</code>
                  <label className="flex shrink-0 items-center gap-1.5 text-sm">
                    <input
                      type="checkbox"
                      checked={k.required}
                      onChange={(e) => setKesan(p.config.kesanTypes.map((x, j) => (j === i ? { ...x, required: e.target.checked } : x)))}
                    />
                    Wajib
                  </label>
                  <button className="btn-ghost px-2 text-red-500" onClick={() => setKesan(p.config.kesanTypes.filter((_, j) => j !== i))}>
                    ✕
                  </button>
                </div>
                {!!depts.data?.length &&
                  (
                    [
                      ["hiddenFor", "Tidak dipakai untuk:"],
                      ...(k.required ? ([["optionalFor", "Tidak wajib untuk:"]] as const) : []),
                    ] as const
                  ).map(([field, title]) => (
                    <div key={field} className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-1 text-xs text-zinc-500">
                      <span className="w-32 shrink-0">{title}</span>
                      {[...depts.data!]
                        .sort((a, b) => a.sort - b.sort)
                        .map((d) => {
                          const list = k[field] ?? [];
                          const on = list.includes(d.id);
                          return (
                            <button
                              key={d.id}
                              type="button"
                              className={`rounded-full border px-2 py-0.5 ${on ? "border-brand-300 bg-brand-50 text-brand-700" : "border-zinc-200 text-zinc-400 hover:text-zinc-600"}`}
                              onClick={() =>
                                setKesan(
                                  p.config.kesanTypes.map((x, j) =>
                                    j === i ? { ...x, [field]: on ? list.filter((id) => id !== d.id) : [...list, d.id] } : x,
                                  ),
                                )
                              }
                            >
                              {on ? "✓ " : ""}
                              {d.name}
                            </button>
                          );
                        })}
                    </div>
                  ))}
                </div>
              ))}
              <button
                className="btn-ghost text-brand-700"
                onClick={() => {
                  const label = prompt("Kesan pesan dari siapa? (mis. Kadep)");
                  if (!label?.trim()) return;
                  const used = new Set(p.config.kesanTypes.map((x) => x.key));
                  setKesan([...p.config.kesanTypes, { key: uniqueKey(label, used), label: label.trim(), required: true }]);
                }}
              >
                + Tambah jenis kesan pesan
              </button>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-1 font-semibold">Template email</h2>
            <p className="mb-4 text-xs text-zinc-500">
              Variabel: <code>{"{{nama}}"}</code> <code>{"{{departemen}}"}</code> <code>{"{{periode}}"}</code> <code>{"{{total}}"}</code>
            </p>
            <label className="label">Subjek</label>
            <input className="input mb-3" value={p.email_subject} onChange={(e) => set({ email_subject: e.target.value })} />
            <label className="label">Isi email</label>
            <textarea className="input min-h-48 font-mono text-xs" value={p.email_body} onChange={(e) => set({ email_body: e.target.value })} />
          </section>
        </div>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-1 font-semibold">Sambutan ketua</h2>
            <p className="mb-4 text-xs text-zinc-500">
              Dipakai di slide lewat elemen gambar &quot;Foto ketua&quot; dan teks <code>{"{{pengantar}}"}</code>, <code>{"{{ketua.nama}}"}</code>.
            </p>
            <label className="label">Foto ketua</label>
            <ImageUpload value={p.ketua_photo} onChange={(v) => set({ ketua_photo: v })} folder="ketua" className="h-40 w-32" />
            <div className="mt-4 space-y-3">
              <div>
                <label className="label">Nama ketua</label>
                <input className="input" value={p.ketua_nama} onChange={(e) => set({ ketua_nama: e.target.value })} />
              </div>
              <div>
                <label className="label">Jabatan / keterangan</label>
                <input className="input" value={p.ketua_jabatan} onChange={(e) => set({ ketua_jabatan: e.target.value })} />
              </div>
              <div>
                <label className="label">Kata pengantar</label>
                <textarea className="input min-h-72" value={p.pengantar} onChange={(e) => set({ pengantar: e.target.value })} />
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
