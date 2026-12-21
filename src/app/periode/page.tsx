"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, useData } from "@/lib/client/api";
import type { Period, PeriodKind } from "@/lib/types";
import { PERIOD_KIND_LABEL } from "@/lib/util";
import { Badge, Empty, ErrorBox, Loading, Modal, PageHeader, toast } from "@/components/ui";
import { sortPeriods } from "@/components/PeriodPicker";

export default function PeriodsPage() {
  const router = useRouter();
  const { data, error, loading, reload } = useData(() => api.list<Period>("periods"));
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<PeriodKind>("Q1");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [name, setName] = useState("");
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);

  const autoName = `${PERIOD_KIND_LABEL[kind]} ${year}`;

  return (
    <>
      <PageHeader
        title="Periode"
        desc="Setiap periode (Kuartal 1, 2, 3, Final) punya nilai, raport & riwayat kirim sendiri. Periode baru otomatis menyalin pengaturan periode terakhir."
        actions={<button className="btn-primary" onClick={() => setOpen(true)}>+ Periode baru</button>}
      />
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorBox>{error}</ErrorBox>
      ) : !data?.length ? (
        <Empty>Belum ada periode. Buat periode pertama, mis. &quot;Kuartal 1 {year}&quot;.</Empty>
      ) : (
        <div className="card divide-y divide-zinc-100">
          {sortPeriods(data).map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div>
                <div className="flex items-center gap-2 font-medium">
                  {p.name} {p.is_active && <Badge tone="green">Aktif</Badge>}
                </div>
                <div className="text-xs text-zinc-500">
                  {PERIOD_KIND_LABEL[p.kind]} · Kepengurusan {p.year} · {p.config.aspects.length} aspek ·{" "}
                  {p.config.kesanTypes.length} kesan pesan
                </div>
              </div>
              <div className="flex gap-2">
                {!p.is_active && (
                  <button
                    className="btn-secondary"
                    onClick={async () => {
                      await api.update("periods", p.id, { is_active: true });
                      localStorage.setItem("periodId", p.id);
                      reload();
                    }}
                  >
                    Jadikan aktif
                  </button>
                )}
                <Link className="btn-secondary" href={`/periode/${p.id}`}>
                  Pengaturan
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Periode baru">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const p = await api.create<Period>("periods", { name: name.trim() || autoName, kind, year, is_active: active });
              if (active) localStorage.setItem("periodId", p.id);
              toast("Periode dibuat");
              router.push(`/periode/${p.id}`);
            } catch (err) {
              toast(String((err as Error).message), "err");
              setBusy(false);
            }
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Jenis</label>
              <select className="input" value={kind} onChange={(e) => setKind(e.target.value as PeriodKind)}>
                {Object.entries(PERIOD_KIND_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Tahun kepengurusan</label>
              <input className="input" value={year} onChange={(e) => setYear(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label">Nama periode</label>
            <input className="input" placeholder={autoName} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Jadikan periode aktif
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Batal</button>
            <button className="btn-primary" disabled={busy}>Buat periode</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
