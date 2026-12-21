"use client";
import { useRef } from "react";
import { BG_OPTS } from "@/lib/client/image";
import { FONTS, FONT_KEYS } from "@/lib/fonts";
import type { Department, FontKey, PeriodConfig, Slide, SlideElement, TextEl } from "@/lib/types";
import { listVariables } from "@/lib/variables";
import { ImageUpload } from "./ImageUpload";

const TYPE_LABEL = { text: "Teks", image: "Gambar", bar: "Bar nilai", rect: "Kotak" } as const;

function Num({ label, value, onChange, step = 1 }: { label: string; value: number | undefined; onChange: (v: number) => void; step?: number }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input type="number" step={step} className="input px-2 py-1" value={value ?? 0} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

function Color({ label, value, onChange }: { label: string; value: string | undefined; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="label">{label}</label>
      <div className="flex items-center gap-1.5">
        <input type="color" className="h-8 w-9 shrink-0 cursor-pointer rounded border border-zinc-300" value={value || "#000000"} onChange={(e) => onChange(e.target.value)} />
        <input className="input px-2 py-1 font-mono text-xs" value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
      </div>
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex overflow-hidden rounded-lg border border-zinc-300">
      {options.map(([v, l]) => (
        <button key={v} type="button" onClick={() => onChange(v)} className={`flex-1 px-2 py-1 text-xs ${value === v ? "bg-brand-600 text-white" : "bg-white hover:bg-zinc-50"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

export function ElementProps({
  el,
  config,
  dept,
  onChange,
  onDelete,
  onDuplicate,
  onOrder,
}: {
  el: SlideElement;
  config: PeriodConfig;
  dept: Department | null;
  onChange: (patch: Partial<SlideElement>, merge?: boolean) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onOrder: (dir: "front" | "back") => void;
}) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const vars = listVariables(config, dept);
  const groups = [...new Set(vars.map((v) => v.group))];
  const numericVars = vars.filter((v) => /^(aspek|nilai|kontribusi|total)|\.nilai$/.test(v.key));

  const insertVar = (key: string) => {
    if (el.type !== "text") return;
    const ta = textRef.current;
    const token = `{{${key}}}`;
    const s = ta?.selectionStart ?? el.text.length;
    const e = ta?.selectionEnd ?? el.text.length;
    onChange({ text: el.text.slice(0, s) + token + el.text.slice(e) } as Partial<TextEl>, false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{TYPE_LABEL[el.type]}</h3>
        <div className="flex gap-1">
          <button className="btn-ghost px-2 py-1 text-xs" title="Ke depan" onClick={() => onOrder("front")}>⬆</button>
          <button className="btn-ghost px-2 py-1 text-xs" title="Ke belakang" onClick={() => onOrder("back")}>⬇</button>
          <button className="btn-ghost px-2 py-1 text-xs" title="Duplikat (Ctrl+D)" onClick={onDuplicate}>⧉</button>
          <button className="btn-ghost px-2 py-1 text-xs text-red-600" title="Hapus (Delete)" onClick={onDelete}>✕</button>
        </div>
      </div>

      {el.type === "text" && (
        <>
          <div>
            <label className="label">Isi teks</label>
            <textarea ref={textRef} className="input min-h-24 text-sm" value={el.text} onChange={(e) => onChange({ text: e.target.value } as Partial<TextEl>)} />
            <select className="input mt-1.5 py-1 text-xs" value="" onChange={(e) => e.target.value && insertVar(e.target.value)}>
              <option value="">+ Sisipkan variabel…</option>
              {groups.map((g) => (
                <optgroup key={g} label={g}>
                  {vars.filter((v) => v.group === g).map((v) => (
                    <option key={v.key} value={v.key}>{v.label} — {`{{${v.key}}}`}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Font</label>
              <select className="input px-2 py-1" value={el.font} onChange={(e) => onChange({ font: e.target.value as FontKey } as Partial<TextEl>, false)}>
                {FONT_KEYS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Tebal</label>
              <select className="input px-2 py-1" value={el.weight} onChange={(e) => onChange({ weight: Number(e.target.value) } as Partial<TextEl>, false)}>
                {FONTS[el.font].weights.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
            </div>
            <Num label="Ukuran" value={el.size} onChange={(v) => onChange({ size: v } as Partial<TextEl>)} />
            <Num label="Jarak baris" step={0.05} value={el.lineHeight} onChange={(v) => onChange({ lineHeight: v } as Partial<TextEl>)} />
          </div>
          <Color label="Warna" value={el.color} onChange={(v) => onChange({ color: v } as Partial<TextEl>)} />
          <div>
            <label className="label">Rata</label>
            <Seg value={el.align} options={[["left", "Kiri"], ["center", "Tengah"], ["right", "Kanan"], ["justify", "Penuh"]]} onChange={(v) => onChange({ align: v } as Partial<TextEl>, false)} />
          </div>
          <div>
            <label className="label">Posisi vertikal</label>
            <Seg value={el.valign} options={[["top", "Atas"], ["middle", "Tengah"], ["bottom", "Bawah"]]} onChange={(v) => onChange({ valign: v } as Partial<TextEl>, false)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={el.autoFit !== false} onChange={(e) => onChange({ autoFit: e.target.checked } as Partial<TextEl>, false)} />
            Kecilkan otomatis jika teks terlalu panjang
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!el.uppercase} onChange={(e) => onChange({ uppercase: e.target.checked } as Partial<TextEl>, false)} />
            HURUF BESAR
          </label>
        </>
      )}

      {el.type === "image" && (
        <>
          <div>
            <label className="label">Sumber gambar</label>
            <select className="input py-1" value={el.source} onChange={(e) => onChange({ source: e.target.value as "staff" }, false)}>
              <option value="staff">Foto staff (otomatis per orang)</option>
              <option value="ketua">Foto ketua (dari pengaturan periode)</option>
              <option value="static">Gambar tetap (upload)</option>
            </select>
          </div>
          {el.source === "static" && (
            <ImageUpload value={el.src ?? null} onChange={(src) => onChange({ src }, false)} folder="images" opts={{ maxW: 1080, maxH: 1920, png: true }} className="h-24 w-24" />
          )}
          <div>
            <label className="label">Bentuk</label>
            <Seg value={el.shape} options={[["rect", "Kotak"], ["rounded", "Sudut bulat"], ["circle", "Lingkaran"]]} onChange={(v) => onChange({ shape: v }, false)} />
          </div>
          <div>
            <label className="label">Isi bingkai</label>
            <Seg value={el.fit} options={[["cover", "Penuh (crop)"], ["contain", "Utuh"]]} onChange={(v) => onChange({ fit: v }, false)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {el.shape === "rounded" && <Num label="Radius sudut" value={el.radius ?? 24} onChange={(v) => onChange({ radius: v })} />}
            <Num label="Tebal garis tepi" value={el.borderWidth ?? 0} onChange={(v) => onChange({ borderWidth: v })} />
          </div>
          {!!el.borderWidth && <Color label="Warna garis tepi" value={el.borderColor ?? "#ffffff"} onChange={(v) => onChange({ borderColor: v })} />}
        </>
      )}

      {el.type === "bar" && (
        <>
          <div>
            <label className="label">Nilai</label>
            <select className="input py-1 text-xs" value={el.value} onChange={(e) => onChange({ value: e.target.value }, false)}>
              {!numericVars.some((v) => `{{${v.key}}}` === el.value) && <option value={el.value}>{el.value}</option>}
              {numericVars.map((v) => (
                <option key={v.key} value={`{{${v.key}}}`}>{v.label}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Num label="Nilai maksimum" value={el.max} onChange={(v) => onChange({ max: v })} />
            <Num label="Radius" value={el.radius} onChange={(v) => onChange({ radius: v })} />
          </div>
          <Color label="Warna isi" value={el.color} onChange={(v) => onChange({ color: v })} />
          <Color label="Warna latar" value={el.track} onChange={(v) => onChange({ track: v })} />
        </>
      )}

      {el.type === "rect" && (
        <>
          <Color label="Warna isi" value={el.fill} onChange={(v) => onChange({ fill: v })} />
          <div className="grid grid-cols-2 gap-2">
            <Num label="Transparansi (0-1)" step={0.05} value={el.opacity} onChange={(v) => onChange({ opacity: v })} />
            <Num label="Radius" value={el.radius} onChange={(v) => onChange({ radius: v })} />
            <Num label="Tebal garis" value={el.borderWidth} onChange={(v) => onChange({ borderWidth: v })} />
          </div>
          {!!el.borderWidth && <Color label="Warna garis" value={el.borderColor} onChange={(v) => onChange({ borderColor: v })} />}
        </>
      )}

      <div className="border-t border-zinc-100 pt-3">
        <div className="mb-1 text-xs font-medium text-zinc-500">Posisi & ukuran (px, kanvas 1080 lebar)</div>
        <div className="grid grid-cols-3 gap-2">
          <Num label="X" value={el.x} onChange={(v) => onChange({ x: v })} />
          <Num label="Y" value={el.y} onChange={(v) => onChange({ y: v })} />
          <Num label="Putar (°)" value={el.rotate ?? 0} onChange={(v) => onChange({ rotate: v })} />
          <Num label="Lebar" value={el.w} onChange={(v) => onChange({ w: v })} />
          <Num label="Tinggi" value={el.h} onChange={(v) => onChange({ h: v })} />
        </div>
        <label className="label mt-3">Tampil hanya jika variabel terisi</label>
        <input
          className="input py-1 font-mono text-xs"
          placeholder="mis. atribut.keahlian.3.nama (kosong = selalu tampil)"
          value={el.showIf ?? ""}
          onChange={(e) => onChange({ showIf: e.target.value.replace(/[{}\s]/g, "") || undefined }, false)}
        />
      </div>
    </div>
  );
}

export function SlideProps({
  slide,
  height,
  config,
  usedBy,
  onChange,
  onHeight,
  onSelect,
}: {
  slide: Slide;
  height: number;
  config: PeriodConfig;
  usedBy: Department[];
  onChange: (patch: Partial<Slide>, merge?: boolean) => void;
  onHeight: (h: number) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="space-y-4">
      <h3 className="font-semibold">Slide</h3>
      <div>
        <label className="label">Nama slide</label>
        <input className="input" value={slide.name} onChange={(e) => onChange({ name: e.target.value })} />
      </div>
      <div>
        <label className="label">Gambar background</label>
        <p className="mb-2 text-xs text-zinc-500">Desain slide di Canva/PowerPoint tanpa teks yang berubah-ubah, export PNG/JPG ukuran 1080×{height}.</p>
        <ImageUpload value={slide.background} onChange={(background) => onChange({ background }, false)} folder="slides" opts={BG_OPTS} className="h-40 w-24" />
      </div>
      <div>
        <label className="label">Sembunyikan slide jika kosong</label>
        <select className="input py-1 text-xs" value={slide.hideIfEmpty ?? ""} onChange={(e) => onChange({ hideIfEmpty: e.target.value || undefined }, false)}>
          <option value="">Selalu tampilkan</option>
          {config.kesanTypes.map((k) => (
            <option key={k.key} value={`kesan.${k.key}`}>Jika kesan pesan {k.label} kosong</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Elemen di slide ini ({slide.elements.length})</label>
        <div className="space-y-1">
          {slide.elements.map((e) => (
            <button key={e.id} className="block w-full truncate rounded-md px-2 py-1 text-left text-xs hover:bg-zinc-100" onClick={() => onSelect(e.id)}>
              <span className="text-zinc-400">{TYPE_LABEL[e.type]}:</span>{" "}
              {e.type === "text" ? e.text.slice(0, 40) : e.type === "image" ? e.source : e.type === "bar" ? e.value : e.fill}
            </button>
          ))}
        </div>
      </div>
      <div className="border-t border-zinc-100 pt-3 text-xs text-zinc-500">
        <div className="mb-2">Dipakai oleh: {usedBy.length ? usedBy.map((d) => d.name).join(", ") : "belum ada departemen"}</div>
        <label className="label">Tinggi kanvas (lebar 1080)</label>
        <select className="input py-1 text-xs" value={height} onChange={(e) => onHeight(Number(e.target.value))}>
          <option value={1920}>1920 — portrait 9:16 (story)</option>
          <option value={1350}>1350 — portrait 4:5</option>
          <option value={1080}>1080 — persegi</option>
          <option value={1528}>1528 — A4 portrait</option>
          <option value={608}>608 — landscape 16:9</option>
        </select>
      </div>
    </div>
  );
}
