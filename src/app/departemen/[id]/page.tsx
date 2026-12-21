"use client";
/* eslint-disable @next/next/no-img-element */
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, useData } from "@/lib/client/api";
import { prepareImage, PHOTO_OPTS } from "@/lib/client/image";
import type { Department, Staff, Template } from "@/lib/types";
import { fileUrl, norm, resolveTemplate } from "@/lib/util";
import { AttributeList } from "@/components/AttributeList";
import { ImageUpload } from "@/components/ImageUpload";
import { Badge, Empty, ErrorBox, Loading, Modal, PageHeader, toast } from "@/components/ui";

export default function DepartmentPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error, loading, reload } = useData(async () => {
    const [dept, staff, templates, departments] = await Promise.all([
      api.one<Department>("departments", id),
      api.list<Staff>("staff", { department_id: id }),
      api.list<Template>("templates"),
      api.list<Department>("departments"),
    ]);
    return { dept, staff: staff.sort((a, b) => a.name.localeCompare(b.name)), templates, departments };
  }, [id]);
  const [dDraft, setD] = useState<Department | null>(null);
  const d = dDraft ?? data?.dept ?? null;
  const [dirty, setDirty] = useState(false);
  const [edit, setEdit] = useState<Partial<Staff> | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const bulkRef = useRef<HTMLInputElement>(null);
  const [bulk, setBulk] = useState<{ done: number; total: number; unmatched: string[] } | null>(null);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data || !d) return null;

  const set = (patch: Partial<Department>) => {
    setD({ ...d, ...patch });
    setDirty(true);
  };
  const staff = data.staff.filter((s) => showInactive || s.active);

  const bulkUpload = async (files: FileList) => {
    const list = Array.from(files);
    const byName = new Map(data.staff.map((s) => [norm(s.name), s]));
    const unmatched: string[] = [];
    setBulk({ done: 0, total: list.length, unmatched });
    for (const f of list) {
      // nama file = nama staff (boleh ada akhiran _Jurusan atau (1))
      const base = f.name.replace(/\.[^.]+$/, "");
      const candidates = [base, base.split("_")[0], base.replace(/\(\d+\)$/, "")];
      const s = candidates.map((c) => byName.get(norm(c))).find(Boolean);
      if (!s) unmatched.push(f.name);
      else {
        try {
          const path = await api.upload(await prepareImage(f, PHOTO_OPTS), "staff");
          await api.update("staff", s.id, { photo: path });
        } catch (e) {
          unmatched.push(`${f.name} (${(e as Error).message})`);
        }
      }
      setBulk((b) => (b ? { ...b, done: b.done + 1, unmatched: [...unmatched] } : b));
    }
    reload();
  };

  return (
    <>
      <PageHeader
        title={d.name}
        desc="Pengaturan departemen dan daftar staff (berlaku untuk semua periode)."
        actions={
          <>
            <button
              className="btn-danger"
              onClick={async () => {
                if (!confirm(`Hapus departemen ${d.name} beserta semua staff-nya?`)) return;
                await api.remove("departments", d.id);
                router.push("/departemen");
              }}
            >
              Hapus
            </button>
            <button
              className="btn-primary"
              disabled={!dirty}
              onClick={async () => {
                await api.update("departments", d.id, { name: d.name, label: d.label, template_id: d.template_id, attributes: d.attributes, sort: d.sort });
                setDirty(false);
                toast("Departemen disimpan");
              }}
            >
              {dirty ? "Simpan perubahan" : "Tersimpan"}
            </button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card space-y-4 p-5 lg:col-span-2">
          <h2 className="font-semibold">Pengaturan</h2>
          <div>
            <label className="label">Nama</label>
            <input className="input" value={d.name} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <div>
            <label className="label">Label di raport ({"{{departemen}}"})</label>
            <input className="input" value={d.label} onChange={(e) => set({ label: e.target.value })} />
          </div>
          <div>
            <label className="label">Template raport</label>
            <select className="input" value={d.template_id ?? ""} onChange={(e) => set({ template_id: e.target.value || null })}>
              <option value="">Default ({resolveTemplate(null, data.templates)?.name ?? "belum ada template"})</option>
              {data.templates.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Urutan tampil</label>
            <input type="number" className="input" value={d.sort} onChange={(e) => set({ sort: Number(e.target.value) })} />
          </div>
          <div>
            <h3 className="mb-1 text-sm font-semibold">Atribut keahlian departemen</h3>
            <p className="mb-3 text-xs text-zinc-500">
              Dipakai untuk aspek yang ditandai &quot;atribut beda per departemen&quot; (mis. KEAHLIAN BIRO / DEPARTEMEN).
            </p>
            <AttributeList
              items={d.attributes}
              usedKeys={new Set()}
              keyPrefix="k "
              onChange={(attributes) => set({ attributes })}
            />
          </div>
        </section>

        <section className="card p-5 lg:col-span-3">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Staff ({data.staff.filter((s) => s.active).length})</h2>
            <div className="flex flex-wrap gap-2">
              <label className="flex items-center gap-1.5 text-xs text-zinc-500">
                <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Tampilkan nonaktif
              </label>
              <button className="btn-secondary" onClick={() => bulkRef.current?.click()}>Upload foto massal</button>
              <button className="btn-primary" onClick={() => setEdit({ name: "", email: "", photo: null, active: true })}>+ Staff</button>
              <input
                ref={bulkRef}
                type="file"
                multiple
                accept="image/*,.heic,.heif"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) bulkUpload(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
          <p className="mb-4 text-xs text-zinc-500">
            Staff juga otomatis ditambahkan saat import CSV nilai. Upload foto massal: nama file = nama staff (mis. <code>Evina Fitriyani.jpg</code>).
          </p>
          {!staff.length ? (
            <Empty>Belum ada staff.</Empty>
          ) : (
            <div className="divide-y divide-zinc-100">
              {staff.map((s) => (
                <div key={s.id} className="flex items-center gap-3 py-2.5">
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-zinc-100">
                    {s.photo && <img src={fileUrl(s.photo)!} alt="" className="h-full w-full object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">
                      {s.name} {!s.active && <Badge>nonaktif</Badge>}
                    </div>
                    <div className="truncate text-xs text-zinc-500">{s.email || <span className="text-red-500">email kosong</span>}</div>
                  </div>
                  {!s.photo && <Badge tone="amber">tanpa foto</Badge>}
                  <button className="btn-ghost text-xs" onClick={() => setEdit(s)}>Edit</button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <Modal open={!!bulk} onClose={() => bulk && bulk.done === bulk.total && setBulk(null)} title="Upload foto massal">
        {bulk && (
          <div className="space-y-3 text-sm">
            <p>{bulk.done} / {bulk.total} file diproses{bulk.done < bulk.total ? "…" : " ✓"}</p>
            {bulk.unmatched.length > 0 && (
              <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                <b>Tidak cocok dengan nama staff:</b>
                <ul className="mt-1 list-disc pl-4">{bulk.unmatched.map((u) => <li key={u}>{u}</li>)}</ul>
              </div>
            )}
            {bulk.done === bulk.total && <button className="btn-primary" onClick={() => setBulk(null)}>Selesai</button>}
          </div>
        )}
      </Modal>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit staff" : "Tambah staff"}>
        {edit && (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const body = { name: edit.name?.trim(), email: edit.email?.trim() ?? "", photo: edit.photo ?? null, active: edit.active ?? true, department_id: edit.department_id ?? d.id };
                if (edit.id) await api.update("staff", edit.id, body);
                else await api.create("staff", body);
                setEdit(null);
                reload();
              } catch (err) {
                toast((err as Error).message, "err");
              }
            }}
          >
            <ImageUpload value={edit.photo ?? null} onChange={(photo) => setEdit({ ...edit, photo })} folder="staff" round className="h-24 w-24" />
            <div>
              <label className="label">Nama lengkap</label>
              <input className="input" required value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Email</label>
              <input type="email" className="input" value={edit.email ?? ""} onChange={(e) => setEdit({ ...edit, email: e.target.value })} />
            </div>
            {edit.id && (
              <div>
                <label className="label">Departemen</label>
                <select className="input" value={edit.department_id} onChange={(e) => setEdit({ ...edit, department_id: e.target.value })}>
                  {data.departments.map((x) => (
                    <option key={x.id} value={x.id}>{x.name}</option>
                  ))}
                </select>
              </div>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={edit.active ?? true} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
              Aktif (staff nonaktif tidak muncul di periode baru, riwayat tetap tersimpan)
            </label>
            <div className="flex justify-between gap-2">
              {edit.id ? (
                <button
                  type="button"
                  className="btn-danger"
                  onClick={async () => {
                    if (!confirm(`Hapus ${edit.name} PERMANEN beserta semua nilai & riwayatnya? (Pilih nonaktif jika hanya ingin menyembunyikan)`)) return;
                    await api.remove("staff", edit.id!);
                    setEdit(null);
                    reload();
                  }}
                >
                  Hapus permanen
                </button>
              ) : <span />}
              <div className="flex gap-2">
                <button type="button" className="btn-secondary" onClick={() => setEdit(null)}>Batal</button>
                <button className="btn-primary">Simpan</button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
