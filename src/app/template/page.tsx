"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, useData } from "@/lib/client/api";
import { importPptx } from "@/lib/client/pptx";
import { DEFAULT_CONFIG } from "@/lib/scoring";
import { defaultSlides } from "@/lib/templates";
import type { Department, Period, Template } from "@/lib/types";
import { sampleContext } from "@/lib/variables";
import { SlideView } from "@/components/SlideView";
import { Badge, Empty, ErrorBox, Loading, Modal, PageHeader, toast } from "@/components/ui";
import { defaultPeriodId } from "@/components/PeriodPicker";

export default function TemplatesPage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const { data, error, loading, reload } = useData(async () => {
    const [templates, periods, departments] = await Promise.all([
      api.list<Template>("templates"),
      api.list<Period>("periods"),
      api.list<Department>("departments"),
    ]);
    return { templates, periods, departments };
  });
  const [importing, setImporting] = useState<{ msg: string; notes?: string[]; id?: string } | null>(null);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return null;
  const period = data.periods.find((p) => p.id === defaultPeriodId(data.periods)) ?? null;
  const config = period?.config ?? DEFAULT_CONFIG;

  const create = async () => {
    const name = prompt("Nama template", "Template Raport");
    if (!name) return;
    const t = await api.create<Template>("templates", { name, slides: defaultSlides(config) });
    router.push(`/template/${t.id}`);
  };

  const onPptx = async (f: File) => {
    setImporting({ msg: "Membaca file…" });
    try {
      const res = await importPptx(f, config, data.departments, (msg) => setImporting({ msg }));
      const t = await api.create<Template>("templates", {
        name: f.name.replace(/\.pptx$/i, ""),
        height: res.height,
        slides: res.slides,
      });
      setImporting({ msg: `Selesai: ${res.slides.length} slide diimpor.`, notes: res.notes, id: t.id });
      reload();
    } catch (e) {
      setImporting(null);
      toast(`Gagal import: ${(e as Error).message}`, "err");
    }
  };

  return (
    <>
      <PageHeader
        title="Template Raport"
        desc="Setiap slide = gambar background (export dari Canva/PowerPoint) + kotak teks/foto/nilai yang bisa digeser. Satu template bisa dipakai beberapa departemen."
        actions={
          <>
            <button className="btn-secondary" onClick={() => fileRef.current?.click()}>⬆ Import PPTX</button>
            <button className="btn-primary" onClick={create}>+ Template baru</button>
            <input
              ref={fileRef}
              type="file"
              accept=".pptx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) onPptx(f);
              }}
            />
          </>
        }
      />
      {!data.templates.length ? (
        <Empty>
          Belum ada template. Klik <b>Import PPTX</b> untuk memakai file template lama (mis. <code>Pekil.pptx</code>), atau{" "}
          <b>Template baru</b> untuk mulai dari kerangka 9 slide.
        </Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.templates.map((t) => {
            const used = data.departments.filter((d) => d.template_id === t.id);
            const ctx = period ? sampleContext(period, used[0] ?? null) : {};
            return (
              <div key={t.id} className="card overflow-hidden">
                <Link href={`/template/${t.id}`} className="flex gap-1.5 overflow-hidden bg-zinc-100 p-3">
                  {t.slides.slice(0, 3).map((sl) => (
                    <SlideView key={sl.id} slide={sl} ctx={ctx} width={t.width} height={t.height} scale={0.075} photos={{ ketua: period?.ketua_photo }} />
                  ))}
                </Link>
                <div className="p-4">
                  <div className="font-semibold">{t.name}</div>
                  <div className="mt-1 text-xs text-zinc-500">{t.slides.length} slide · diubah {new Date(t.updated_at).toLocaleDateString("id-ID")}</div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {used.length ? used.map((d) => <Badge key={d.id} tone="brand">{d.name}</Badge>) : <Badge>Belum dipakai</Badge>}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Link href={`/template/${t.id}`} className="btn-primary py-1.5 text-xs">Edit</Link>
                    <button
                      className="btn-secondary py-1.5 text-xs"
                      onClick={async () => {
                        await api.create("templates", { name: `${t.name} (salinan)`, width: t.width, height: t.height, slides: t.slides });
                        reload();
                      }}
                    >
                      Duplikat
                    </button>
                    <button
                      className="btn-ghost py-1.5 text-xs text-red-600"
                      onClick={async () => {
                        if (!confirm(`Hapus template ${t.name}?${used.length ? ` Dipakai oleh ${used.length} departemen.` : ""}`)) return;
                        await api.remove("templates", t.id);
                        reload();
                      }}
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Modal open={!!importing} onClose={() => importing?.id && setImporting(null)} title="Import PPTX">
        {importing && (
          <div className="space-y-3 text-sm">
            <p>{importing.msg}</p>
            {importing.notes && importing.notes.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-xs text-zinc-600">{importing.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            )}
            {importing.id && (
              <div className="flex justify-end gap-2">
                <button className="btn-secondary" onClick={() => setImporting(null)}>Tutup</button>
                <Link className="btn-primary" href={`/template/${importing.id}`}>Buka editor</Link>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
