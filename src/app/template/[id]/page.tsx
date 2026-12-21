"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, useData } from "@/lib/client/api";
import { BG_OPTS, prepareImage } from "@/lib/client/image";
import { DEFAULT_CONFIG } from "@/lib/scoring";
import { cloneElement, newBar, newImage, newRect, newSlide, newText } from "@/lib/templates";
import type { Department, Period, Score, Slide, SlideElement, Staff, Template } from "@/lib/types";
import { uid } from "@/lib/util";
import { buildContext, sampleContext, type Ctx } from "@/lib/variables";
import { SlideView } from "@/components/SlideView";
import { ErrorBox, Loading, toast } from "@/components/ui";
import { defaultPeriodId } from "@/components/PeriodPicker";
import { ElementProps, SlideProps } from "@/components/EditorProps";

type Handle = "move" | "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export default function TemplateEditorPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading } = useData(async () => {
    const [template, periods, departments] = await Promise.all([
      api.one<Template>("templates", id),
      api.list<Period>("periods"),
      api.list<Department>("departments"),
    ]);
    const period = periods.find((p) => p.id === defaultPeriodId(periods)) ?? null;
    const usedBy = departments.filter((d) => d.template_id === id);
    const staff = (await Promise.all(usedBy.map((d) => api.list<Staff>("staff", { department_id: d.id, active: true })))).flat();
    const scores = period ? await api.list<Score>("scores", { period_id: period.id }) : [];
    return { template, period, departments, usedBy, staff, scores };
  }, [id]);

  const [nameDraft, setName] = useState<string | null>(null);
  const [slidesDraft, setSlides] = useState<Slide[] | null>(null);
  const [heightDraft, setHeight] = useState<number | null>(null);
  const name = nameDraft ?? data?.template.name ?? "";
  const slides = useMemo(() => slidesDraft ?? data?.template.slides ?? [], [slidesDraft, data]);
  const height = heightDraft ?? (data?.template.height || 1920);
  const [cur, setCur] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewStaff, setPreviewStaff] = useState<string>("");
  const [zoom, setZoom] = useState<number | null>(null);
  const [fit, setFit] = useState(0.35);
  const past = useRef<Slide[][]>([]);
  const future = useRef<Slide[][]>([]);
  const lastPush = useRef(0);
  const canvasWrap = useRef<HTMLDivElement>(null);
  const bulkRef = useRef<HTMLInputElement>(null);
  const width = 1080;

  // skala agar slide muat di layar
  useEffect(() => {
    const el = canvasWrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setFit(Math.max(0.15, Math.min((r.height - 40) / height, (r.width - 40) / width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [height, data]);
  const scale = zoom ?? fit;

  /** Ubah slides + simpan riwayat undo. merge = gabungkan dengan perubahan sebelumnya (mengetik / drag). */
  const change = useCallback(
    (fn: (s: Slide[]) => Slide[], merge = false) => {
      const now = Date.now();
      if (!merge || now - lastPush.current > 800) {
        past.current.push(slides);
        if (past.current.length > 80) past.current.shift();
        future.current = [];
      }
      lastPush.current = now;
      setSlides(fn(slides));
      setDirty(true);
    },
    [slides],
  );

  const undo = useCallback(() => {
    const p = past.current.pop();
    if (!p) return;
    future.current.push(slides);
    setSlides(p);
    setDirty(true);
  }, [slides]);
  const redo = useCallback(() => {
    const f = future.current.pop();
    if (!f) return;
    past.current.push(slides);
    setSlides(f);
    setDirty(true);
  }, [slides]);

  const slide = slides[cur];
  const selected = slide?.elements.find((e) => e.id === sel) ?? null;

  const updateEl = useCallback(
    (elId: string, patch: Partial<SlideElement>, merge = true) =>
      change(
        (ss) =>
          ss.map((s, i) =>
            i !== cur ? s : { ...s, elements: s.elements.map((e) => (e.id === elId ? ({ ...e, ...patch } as SlideElement) : e)) },
          ),
        merge,
      ),
    [change, cur],
  );
  const updateSlide = (patch: Partial<Slide>, merge = true) => change((ss) => ss.map((s, i) => (i === cur ? { ...s, ...patch } : s)), merge);
  const addEl = (el: SlideElement) => {
    change((ss) => ss.map((s, i) => (i === cur ? { ...s, elements: [...s.elements, el] } : s)));
    setSel(el.id);
  };
  const removeEl = useCallback(
    (elId: string) => {
      change((ss) => ss.map((s, i) => (i === cur ? { ...s, elements: s.elements.filter((e) => e.id !== elId) } : s)));
      setSel(null);
    },
    [change, cur],
  );

  const save = useCallback(async () => {
    setSaving(true);
    try {
      await api.update("templates", id, { name, slides, height });
      setDirty(false);
      toast("Template disimpan");
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setSaving(false);
    }
  }, [id, name, slides, height]);

  // keyboard
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
        return;
      }
      if (typing) return;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (selected && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        removeEl(selected.id);
      } else if (selected && mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        const c = cloneElement(selected);
        change((ss) => ss.map((s, i) => (i === cur ? { ...s, elements: [...s.elements, c] } : s)));
        setSel(c.id);
      } else if (selected && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -d : e.key === "ArrowRight" ? d : 0;
        const dy = e.key === "ArrowUp" ? -d : e.key === "ArrowDown" ? d : 0;
        updateEl(selected.id, { x: selected.x + dx, y: selected.y + dy });
      } else if (e.key === "Escape") setSel(null);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [selected, save, undo, redo, removeEl, updateEl, change, cur]);

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  // data untuk preview
  const period = data?.period ?? null;
  const previewDept = useMemo(() => {
    const s = data?.staff.find((x) => x.id === previewStaff);
    return data?.departments.find((d) => d.id === (s?.department_id ?? data?.usedBy[0]?.id)) ?? null;
  }, [data, previewStaff]);
  const ctx: Ctx = useMemo(() => {
    if (!period) return {};
    const s = data?.staff.find((x) => x.id === previewStaff);
    if (!s) return sampleContext(period, previewDept);
    return buildContext(period, previewDept, s, data?.scores.find((x) => x.staff_id === s.id));
  }, [period, data, previewStaff, previewDept]);
  const photos = { staff: data?.staff.find((x) => x.id === previewStaff)?.photo ?? null, ketua: period?.ketua_photo ?? null };

  // drag & resize
  const startDrag = useCallback((e: React.PointerEvent, el: SlideElement, handle: Handle) => {
    e.stopPropagation();
    e.preventDefault();
    setSel(el.id);
    const sx = e.clientX, sy = e.clientY;
    const o = { x: el.x, y: el.y, w: el.w, h: el.h };
    let first = true;
    const move = (ev: PointerEvent) => {
      const dx = Math.round((ev.clientX - sx) / scale);
      const dy = Math.round((ev.clientY - sy) / scale);
      if (first && Math.abs(dx) + Math.abs(dy) < 2) return;
      const n = { ...o };
      if (handle === "move") {
        n.x = o.x + dx;
        n.y = o.y + dy;
      } else {
        if (handle.includes("e")) n.w = Math.max(10, o.w + dx);
        if (handle.includes("s")) n.h = Math.max(10, o.h + dy);
        if (handle.includes("w")) { n.x = o.x + Math.min(dx, o.w - 10); n.w = Math.max(10, o.w - dx); }
        if (handle.includes("n")) { n.y = o.y + Math.min(dy, o.h - 10); n.h = Math.max(10, o.h - dy); }
        if (ev.shiftKey && el.type === "image") n.h = n.w; // kunci rasio 1:1
      }
      updateEl(el.id, n, !first);
      first = false;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }, [scale, updateEl]);

  const bulkBackgrounds = async (files: FileList) => {
    const list = Array.from(files).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    toast(`Mengupload ${list.length} background…`);
    const paths: string[] = [];
    for (const f of list) paths.push(await api.upload(await prepareImage(f, BG_OPTS), "slides"));
    change((ss) => {
      const out = [...ss];
      paths.forEach((p, i) => {
        if (out[i]) out[i] = { ...out[i], background: p };
        else out.push({ ...newSlide(`Slide ${i + 1}`), background: p });
      });
      return out;
    });
    toast("Background diperbarui sesuai urutan nama file");
  };

  if (loading && !data) return <div className="p-8"><Loading /></div>;
  if (error) return <div className="p-8"><ErrorBox>{error}</ErrorBox></div>;
  if (!data) return null;

  return (
    <div className="flex h-[calc(100vh-0px)] flex-col">
      {/* bar atas */}
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 bg-white px-4 py-2">
        <Link href="/template" className="btn-ghost px-2">←</Link>
        <input className="input w-64 py-1.5 font-medium" value={name} onChange={(e) => { setName(e.target.value); setDirty(true); }} />
        <div className="mx-2 h-6 w-px bg-zinc-200" />
        <button className="btn-ghost px-2" title="Undo (Ctrl+Z)" onClick={undo}>↶</button>
        <button className="btn-ghost px-2" title="Redo (Ctrl+Y)" onClick={redo}>↷</button>
        <div className="mx-2 h-6 w-px bg-zinc-200" />
        <button className="btn-ghost px-2" onClick={() => setZoom(Math.max(0.15, scale - 0.05))}>−</button>
        <button className="btn-ghost w-16 px-1 text-xs" onClick={() => setZoom(null)} title="Pas di layar">{Math.round(scale * 100)}%</button>
        <button className="btn-ghost px-2" onClick={() => setZoom(Math.min(1.5, scale + 0.05))}>+</button>
        <div className="ml-auto flex items-center gap-2">
          <label className="text-xs text-zinc-500">Data preview</label>
          <select className="input w-52 py-1.5 text-xs" value={previewStaff} onChange={(e) => setPreviewStaff(e.target.value)}>
            <option value="">Data contoh</option>
            {data.staff.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          {previewStaff && period && (
            <a className="btn-secondary py-1.5 text-xs" target="_blank" rel="noreferrer" href={`/api/raport?period=${period.id}&staff=${previewStaff}&template=${id}`} title="PDF dari versi template yang sudah disimpan">
              PDF
            </a>
          )}
          <button className="btn-primary py-1.5" onClick={save} disabled={saving || !dirty}>
            {saving ? "Menyimpan…" : dirty ? "Simpan (Ctrl+S)" : "Tersimpan"}
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* daftar slide */}
        <div className="flex w-44 shrink-0 flex-col border-r border-zinc-200 bg-white">
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {slides.map((s, i) => (
              <div key={s.id} className="group relative">
                <button
                  onClick={() => { setCur(i); setSel(null); }}
                  className={`block w-full rounded-md p-1 text-left ring-2 ${i === cur ? "ring-brand-500" : "ring-transparent hover:ring-zinc-300"}`}
                >
                  <div className="pointer-events-none mx-auto w-fit">
                    <SlideView slide={s} ctx={ctx} width={width} height={height} scale={0.12} photos={photos} />
                  </div>
                  <div className="mt-1 truncate text-[11px] text-zinc-600">{i + 1}. {s.name}</div>
                </button>
                <div className="absolute top-1 right-1 hidden flex-col gap-0.5 group-hover:flex">
                  <MiniBtn title="Naik" disabled={i === 0} onClick={() => { change((ss) => { const n = [...ss]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; }); setCur(i - 1); }}>↑</MiniBtn>
                  <MiniBtn title="Turun" disabled={i === slides.length - 1} onClick={() => { change((ss) => { const n = [...ss]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; return n; }); setCur(i + 1); }}>↓</MiniBtn>
                  <MiniBtn title="Duplikat" onClick={() => { change((ss) => [...ss.slice(0, i + 1), { ...s, id: uid("sl"), name: `${s.name} (salinan)`, elements: s.elements.map((e) => ({ ...e, id: uid("el") })) }, ...ss.slice(i + 1)]); setCur(i + 1); }}>⧉</MiniBtn>
                  <MiniBtn title="Hapus" onClick={() => { if (!confirm(`Hapus slide "${s.name}"?`)) return; change((ss) => ss.filter((_, j) => j !== i)); setCur(Math.max(0, Math.min(cur, slides.length - 2))); setSel(null); }}>✕</MiniBtn>
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-1.5 border-t border-zinc-200 p-3">
            <button className="btn-secondary w-full py-1.5 text-xs" onClick={() => { change((ss) => [...ss, newSlide(`Slide ${ss.length + 1}`)]); setCur(slides.length); }}>+ Slide</button>
            <button className="btn-ghost w-full py-1.5 text-xs" onClick={() => bulkRef.current?.click()} title="Pilih banyak gambar (mis. 1.png, 2.png …) dari Canva">Upload background massal</button>
            <input ref={bulkRef} type="file" multiple accept="image/*" className="hidden" onChange={(e) => { if (e.target.files?.length) bulkBackgrounds(e.target.files); e.target.value = ""; }} />
          </div>
        </div>

        {/* kanvas */}
        <div className="flex min-w-0 flex-1 flex-col bg-zinc-100">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-200 bg-white/70 px-3 py-2">
            <span className="mr-1 text-xs text-zinc-500">Tambah:</span>
            <ToolBtn onClick={() => addEl(newText())}>T Teks</ToolBtn>
            <ToolBtn onClick={() => addEl(newText({ text: "{{nama}}", size: 40, weight: 700 }))}>Nama</ToolBtn>
            <ToolBtn onClick={() => addEl(newImage({ source: "staff" }))}>◯ Foto staff</ToolBtn>
            <ToolBtn onClick={() => addEl(newImage({ source: "ketua", shape: "rect", w: 420, h: 520 }))}>▭ Foto ketua</ToolBtn>
            <ToolBtn onClick={() => addEl(newImage({ source: "static", shape: "rect", fit: "contain", w: 300, h: 300 }))}>🖼 Gambar</ToolBtn>
            <ToolBtn onClick={() => addEl(newBar())}>▬ Bar nilai</ToolBtn>
            <ToolBtn onClick={() => addEl(newRect())}>■ Kotak</ToolBtn>
          </div>
          <div ref={canvasWrap} className="relative min-h-0 flex-1 overflow-auto" onPointerDown={() => setSel(null)}>
            {slide ? (
              <div className="flex min-h-full min-w-fit items-center justify-center p-5">
                <SlideView slide={slide} ctx={ctx} width={width} height={height} scale={scale} photos={photos}>
                  {slide.elements.map((el) => (
                    <ElementOverlay key={el.id} el={el} scale={scale} selected={el.id === sel} onStart={startDrag} />
                  ))}
                </SlideView>
              </div>
            ) : (
              <div className="p-10 text-center text-sm text-zinc-500">Belum ada slide. Klik &quot;+ Slide&quot;.</div>
            )}
          </div>
          <div className="border-t border-zinc-200 bg-white/70 px-3 py-1.5 text-[11px] text-zinc-500">
            Geser elemen dengan mouse · tarik kotak kecil untuk ubah ukuran (Shift = 1:1 untuk foto) · panah = geser 1px (Shift 10px) · Ctrl+D duplikat · Delete hapus
          </div>
        </div>

        {/* properti */}
        <div className="w-80 shrink-0 overflow-y-auto border-l border-zinc-200 bg-white p-4">
          {selected ? (
            <ElementProps
              el={selected}
              config={period?.config ?? DEFAULT_CONFIG}
              dept={previewDept}
              onChange={(patch, merge) => updateEl(selected.id, patch, merge)}
              onDelete={() => removeEl(selected.id)}
              onDuplicate={() => addEl(cloneElement(selected))}
              onOrder={(dir) =>
                change((ss) =>
                  ss.map((s, i) => {
                    if (i !== cur) return s;
                    const els = s.elements.filter((e) => e.id !== selected.id);
                    return { ...s, elements: dir === "front" ? [...els, selected] : [selected, ...els] };
                  }),
                )
              }
            />
          ) : slide ? (
            <SlideProps
              slide={slide}
              height={height}
              config={period?.config ?? DEFAULT_CONFIG}
              usedBy={data.usedBy}
              onChange={updateSlide}
              onHeight={(h) => { setHeight(h); setDirty(true); }}
              onSelect={setSel}
            />
          ) : null}
          {!period && (
            <p className="mt-4 rounded-md bg-amber-50 p-2 text-xs text-amber-900">Buat periode dulu agar variabel nilai & preview data muncul.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function ToolBtn({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-brand-300 hover:bg-brand-50" onClick={onClick}>
      {children}
    </button>
  );
}

function MiniBtn({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...p} className="h-5 w-5 rounded bg-white/90 text-[10px] text-zinc-600 shadow ring-1 ring-zinc-200 hover:bg-brand-50 disabled:opacity-30">
      {children}
    </button>
  );
}

const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const CURSOR: Record<Handle, string> = { n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", ne: "nesw-resize", sw: "nesw-resize", nw: "nwse-resize", se: "nwse-resize", move: "move" };

function ElementOverlay({
  el,
  scale,
  selected,
  onStart,
}: {
  el: SlideElement;
  scale: number;
  selected: boolean;
  onStart: (e: React.PointerEvent, el: SlideElement, h: Handle) => void;
}) {
  const w = el.w * scale, h = el.h * scale;
  return (
    <div
      onPointerDown={(e) => onStart(e, el, "move")}
      className={`absolute cursor-move ${selected ? "outline-2 outline-brand-500" : "hover:outline hover:outline-1 hover:outline-brand-400/70"}`}
      style={{ left: el.x * scale, top: el.y * scale, width: w, height: h, transform: el.rotate ? `rotate(${el.rotate}deg)` : undefined }}
    >
      {selected &&
        HANDLES.map((hd) => (
          <div
            key={hd}
            onPointerDown={(e) => onStart(e, el, hd)}
            className="absolute h-2.5 w-2.5 rounded-sm border border-brand-600 bg-white"
            style={{
              left: hd.includes("w") ? -5 : hd.includes("e") ? w - 5 : w / 2 - 5,
              top: hd.includes("n") ? -5 : hd.includes("s") ? h - 5 : h / 2 - 5,
              cursor: CURSOR[hd],
            }}
          />
        ))}
    </div>
  );
}
