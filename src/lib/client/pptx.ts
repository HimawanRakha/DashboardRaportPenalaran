"use client";
import { api } from "./api";
import { BG_OPTS, prepareImage } from "./image";
import { newImage, newText } from "../templates";
import { attributesOf } from "../scoring";
import type { Department, FontKey, PeriodConfig, Slide, SlideElement } from "../types";
import { norm, uid } from "../util";

const NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const NS_P = "http://schemas.openxmlformats.org/presentationml/2006/main";
const NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const EMU_PER_IN = 914400;

function mapFont(tf: string | null): { font: FontKey; weight: number } {
  const t = (tf ?? "").toLowerCase();
  if (t.includes("impact") || t.includes("anton")) return { font: "Anton", weight: 400 };
  if (t.includes("bebas")) return { font: "Bebas Neue", weight: 400 };
  if (t.includes("arial black")) return { font: "Montserrat", weight: 800 };
  if (t.includes("times") || t.includes("georgia") || t.includes("lora")) return { font: "Lora", weight: 400 };
  if (t.includes("montserrat")) return { font: "Montserrat", weight: 400 };
  return { font: "Poppins", weight: 400 };
}

/** Ubah {{Placeholder Lama}} menjadi variabel baru. */
function mapPlaceholder(raw: string, config: PeriodConfig, depts: Department[]): string {
  const n = norm(raw);
  if (n === "nama") return "{{nama}}";
  if (["departemen", "dept", "namadept", "biro"].includes(n)) return "{{departemen}}";
  for (const k of config.kesanTypes) if (n.includes(norm(k.label)) && (n.includes("kesan") || n === norm(k.label))) return `{{kesan.${k.key}}}`;
  for (const a of config.aspects) if (n === norm(a.name) || norm(a.name).startsWith(n)) return `{{aspek.${a.key}}}`;
  for (const a of config.aspects) {
    if (a.perDepartment) continue;
    for (const at of attributesOf(a, null)) {
      const an = norm(at.name);
      if (an === n || an.startsWith(n) || n.startsWith(an)) return `{{nilai.${at.key}}}`;
    }
  }
  for (const d of depts) for (const at of d.attributes) if (norm(at.name) === n) {
    const dep = config.aspects.find((x) => x.perDepartment);
    const i = d.attributes.indexOf(at) + 1;
    if (dep) return `{{atribut.${dep.key}.${i}.nilai}}`;
  }
  return `{{${raw.trim()}}}`;
}

export type ImportReport = { slides: Slide[]; height: number; notes: string[] };

export async function importPptx(
  file: File,
  config: PeriodConfig,
  depts: Department[],
  onProgress: (msg: string) => void,
): Promise<ImportReport> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(file);
  const parse = async (p: string) => {
    const f = zip.file(p);
    if (!f) return null;
    return new DOMParser().parseFromString(await f.async("string"), "application/xml");
  };
  const rels = async (p: string) => {
    const dir = p.substring(0, p.lastIndexOf("/"));
    const name = p.substring(p.lastIndexOf("/") + 1);
    const doc = await parse(`${dir}/_rels/${name}.rels`);
    const map = new Map<string, string>();
    doc?.querySelectorAll("Relationship").forEach((r) => {
      const target = r.getAttribute("Target") ?? "";
      // resolusi path relatif
      const parts = (target.startsWith("/") ? target.slice(1) : `${dir}/${target}`).split("/");
      const out: string[] = [];
      for (const s of parts) {
        if (s === "..") out.pop();
        else if (s !== ".") out.push(s);
      }
      map.set(r.getAttribute("Id") ?? "", out.join("/"));
    });
    return map;
  };

  const pres = await parse("ppt/presentation.xml");
  if (!pres) throw new Error("Bukan file PPTX yang valid");
  const sz = pres.getElementsByTagNameNS(NS_P, "sldSz")[0];
  const cx = Number(sz?.getAttribute("cx") ?? 10287000);
  const cy = Number(sz?.getAttribute("cy") ?? 18288000);
  const S = 1080 / cx; // EMU -> px desain
  const ptToPx = 1080 / (cx / 12700);
  const height = Math.round(cy * S);

  const presRels = await rels("ppt/presentation.xml");
  const slidePaths = Array.from(pres.getElementsByTagNameNS(NS_P, "sldId")).map(
    (s) => presRels.get(s.getAttributeNS(NS_R, "id") ?? "") ?? "",
  );

  const notes: string[] = [];
  const uploaded = new Map<string, string>();
  const uploadMedia = async (p: string, bg: boolean) => {
    if (uploaded.has(p)) return uploaded.get(p)!;
    const f = zip.file(p);
    if (!f) return null;
    const blob = await f.async("blob");
    const img = await prepareImage(new Blob([blob], { type: p.endsWith(".png") ? "image/png" : "image/jpeg" }), bg ? BG_OPTS : { maxW: 1080, maxH: 1920, png: p.endsWith(".png") });
    const path = await api.upload(img, bg ? "slides" : "images");
    uploaded.set(p, path);
    return path;
  };

  const slides: Slide[] = [];
  for (const [si, sp] of slidePaths.entries()) {
    onProgress(`Memproses slide ${si + 1} / ${slidePaths.length}…`);
    const doc = await parse(sp);
    if (!doc) continue;
    const r = await rels(sp);
    const xfrm = (el: Element) => {
      const x = el.getElementsByTagNameNS(NS_A, "xfrm")[0];
      const off = x?.getElementsByTagNameNS(NS_A, "off")[0];
      const ext = x?.getElementsByTagNameNS(NS_A, "ext")[0];
      return {
        x: Number(off?.getAttribute("x") ?? 0) * S,
        y: Number(off?.getAttribute("y") ?? 0) * S,
        w: Number(ext?.getAttribute("cx") ?? 0) * S,
        h: Number(ext?.getAttribute("cy") ?? 0) * S,
        rot: Number(x?.getAttribute("rot") ?? 0) / 60000,
      };
    };

    // gambar: terbesar = background
    const pics = Array.from(doc.getElementsByTagNameNS(NS_P, "pic")).map((pic) => {
      const blip = pic.getElementsByTagNameNS(NS_A, "blip")[0];
      const media = r.get(blip?.getAttributeNS(NS_R, "embed") ?? "") ?? "";
      return { media, ...xfrm(pic) };
    }).filter((p) => p.media);
    pics.sort((a, b) => b.w * b.h - a.w * a.h);
    let background: string | null = null;
    const elements: SlideElement[] = [];
    const bgPic = pics[0] && pics[0].w * pics[0].h > 1080 * height * 0.6 ? pics.shift()! : null;
    if (bgPic) background = await uploadMedia(bgPic.media, true);
    else {
      // background bawaan slide (<p:bg> berisi gambar)
      const bgEl = doc.getElementsByTagNameNS(NS_P, "bg")[0];
      const blip = bgEl?.getElementsByTagNameNS(NS_A, "blip")[0];
      const media = r.get(blip?.getAttributeNS(NS_R, "embed") ?? "");
      if (media) background = await uploadMedia(media, true);
    }
    for (const p of pics) {
      const path = await uploadMedia(p.media, false);
      if (path) elements.push(newImage({ source: "static", src: path, shape: "rect", fit: "contain", x: Math.round(p.x), y: Math.round(p.y), w: Math.round(p.w), h: Math.round(p.h) }));
    }

    // kotak teks
    let hasNama = false;
    for (const shape of Array.from(doc.getElementsByTagNameNS(NS_P, "sp"))) {
      const paras = Array.from(shape.getElementsByTagNameNS(NS_A, "p"));
      const text = paras
        .map((p) => Array.from(p.getElementsByTagNameNS(NS_A, "t")).map((t) => t.textContent ?? "").join(""))
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      if (!text) continue;
      const box = xfrm(shape);
      const body = shape.getElementsByTagNameNS(NS_A, "bodyPr")[0];
      const ins = (Number(body?.getAttribute("lIns") ?? 91440)) * S;
      const rPr = shape.getElementsByTagNameNS(NS_A, "rPr")[0] ?? shape.getElementsByTagNameNS(NS_A, "endParaRPr")[0];
      const szAttr = Number(rPr?.getAttribute("sz") ?? 1800);
      const color = rPr?.getElementsByTagNameNS(NS_A, "srgbClr")[0]?.getAttribute("val");
      const latin = rPr?.getElementsByTagNameNS(NS_A, "latin")[0]?.getAttribute("typeface") ?? null;
      const algn = shape.getElementsByTagNameNS(NS_A, "pPr")[0]?.getAttribute("algn");
      const anchor = body?.getAttribute("anchor");
      const f = mapFont(latin);
      let content = text.replace(/\{\{([^}]+)\}\}/g, (_, raw: string) => mapPlaceholder(raw, config, depts));
      if (/\{\{nama\}\}/.test(content)) hasNama = true;
      if (!content.includes("{{") && depts.some((d) => norm(d.label) === norm(content) || norm(d.name) === norm(content))) {
        content = "{{departemen}}";
        notes.push(`Slide ${si + 1}: teks "${text}" dijadikan {{departemen}}`);
      }
      if (!content.includes("{{") && content.length > 200) {
        content = "{{pengantar}}";
        notes.push(`Slide ${si + 1}: paragraf panjang dijadikan {{pengantar}} (kata pengantar diatur di halaman Periode)`);
      }
      elements.push(
        newText({
          text: content,
          x: Math.round(box.x + ins),
          y: Math.round(box.y + ins),
          w: Math.round(Math.max(40, box.w - 2 * ins)),
          h: Math.round(Math.max(30, box.h - 2 * ins)),
          rotate: box.rot ? Math.round(box.rot * 10) / 10 : undefined,
          size: Math.round((szAttr / 100) * ptToPx),
          color: color ? `#${color}` : "#3f3f46",
          align: algn === "ctr" ? "center" : algn === "r" ? "right" : algn === "just" ? "justify" : "left",
          valign: anchor === "ctr" ? "middle" : anchor === "b" ? "bottom" : "top",
          font: f.font,
          weight: rPr?.getAttribute("b") === "1" ? 700 : f.weight,
          lineHeight: 1.2,
        }),
      );
    }
    // raport lama menaruh foto staff di slide yang ada {{NAMA}}
    if (hasNama) {
      const px = (inch: number) => Math.round(inch * EMU_PER_IN * S);
      elements.unshift(newImage({ source: "staff", x: px(2.95), y: px(7.9), w: px(5.3), h: px(5.3), shape: "circle" }));
      notes.push(`Slide ${si + 1}: foto staff ditambahkan (posisi sama seperti script lama)`);
    }
    const found = elements.find((e) => e.type === "text" && /\{\{kesan\.(\w+)\}\}/.test(e.text));
    const kesanKey = found && found.type === "text" ? found.text.match(/\{\{(kesan\.\w+)\}\}/)?.[1] : undefined;
    slides.push({ id: uid("sl"), name: `Slide ${si + 1}`, background, elements, hideIfEmpty: kesanKey });
  }
  return { slides, height, notes };
}
