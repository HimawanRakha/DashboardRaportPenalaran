import type { BarEl, ImageEl, PeriodConfig, RectEl, Slide, SlideElement, TextEl } from "./types";
import { uid } from "./util";

export function newText(p: Partial<TextEl> = {}): TextEl {
  return {
    id: uid("el"),
    type: "text",
    x: 140, y: 800, w: 800, h: 80,
    text: "Teks baru",
    font: "Poppins",
    size: 36,
    color: "#3f3f46",
    weight: 600,
    align: "center",
    valign: "middle",
    lineHeight: 1.3,
    autoFit: true,
    ...p,
  };
}
export function newImage(p: Partial<ImageEl> = {}): ImageEl {
  return { id: uid("el"), type: "image", x: 290, y: 700, w: 500, h: 500, source: "staff", shape: "circle", fit: "cover", ...p };
}
export function newBar(p: Partial<BarEl> = {}): BarEl {
  return { id: uid("el"), type: "bar", x: 90, y: 800, w: 900, h: 70, value: "{{total}}", max: 100, color: "#c026d3", track: "#fbcfe8", radius: 35, ...p };
}
export function newRect(p: Partial<RectEl> = {}): RectEl {
  return { id: uid("el"), type: "rect", x: 140, y: 700, w: 800, h: 400, fill: "#f9a8d4", opacity: 0.6, radius: 0, borderWidth: 4, borderColor: "#c026d3", ...p };
}
export function cloneElement(el: SlideElement): SlideElement {
  return { ...el, id: uid("el"), x: el.x + 20, y: el.y + 20 };
}
export function newSlide(name = "Slide baru", elements: SlideElement[] = []): Slide {
  return { id: uid("sl"), name, background: null, elements };
}

const TITLE = { font: "Anton" as const, color: "#312e81", size: 96, weight: 400 };

/** Kerangka 9 slide seperti raport lama. Tinggal upload gambar background per slide. */
export function defaultSlides(config: PeriodConfig): Slide[] {
  const fixed = config.aspects.filter((a) => !a.perDepartment);
  const dep = config.aspects.find((a) => a.perDepartment);
  const attrs = fixed.flatMap((a) => a.attributes);
  // posisi kolom NILAI dari template lama (desain 1080x1920)
  const ys = [564, 657, 758, 854, 953, 1052, 1147, 1243, 1338, 1434, 1533, 1632];
  const rekap: SlideElement[] = [newText({ ...TITLE, text: "REKAP NILAI", x: 90, y: 180, w: 900, h: 160 })];
  attrs.forEach((a, i) => {
    const y = ys[i] ?? 564 + i * 96;
    rekap.push(newText({ text: a.name, x: 330, y, w: 560, h: 60, size: 24, weight: 400, color: "#3f3f46" }));
    rekap.push(newText({ text: `{{nilai.${a.key}}}`, x: 903, y, w: 105, h: 60, font: "Anton", size: 30, weight: 400, color: "#52525b" }));
  });

  const spektrum: SlideElement[] = [newText({ ...TITLE, text: "SPEKTRUM", x: 90, y: 180, w: 900, h: 160 })];
  config.aspects.forEach((a, i) => {
    const y = 460 + i * 230;
    spektrum.push(newText({ text: `${a.name} ({{bobot.${a.key}}})`, x: 90, y, w: 900, h: 60, font: "Montserrat", weight: 800, size: 40, color: "#6d28d9", align: "left" }));
    spektrum.push(newBar({ x: 90, y: y + 70, w: 900, h: 80, value: `{{aspek.${a.key}}}`, radius: 40 }));
    spektrum.push(newText({ text: `{{aspek.${a.key}}}`, x: 830, y: y + 70, w: 140, h: 80, size: 34, weight: 700, color: "#ffffff", align: "right" }));
  });

  const keahlian: SlideElement[] = [newText({ ...TITLE, text: "KEAHLIAN", x: 90, y: 180, w: 900, h: 160 })];
  if (dep) {
    keahlian.push(newText({ text: `{{aspek.${dep.key}}}`, x: 780, y: 690, w: 220, h: 70, font: "Anton", size: 44, weight: 400, color: "#52525b" }));
    for (let i = 1; i <= 3; i++) {
      keahlian.push(newText({ text: `{{atribut.${dep.key}.${i}.nama}}`, x: 120, y: 900 + i * 110, w: 640, h: 80, size: 30, align: "left", weight: 400 }));
      keahlian.push(newText({ text: `{{atribut.${dep.key}.${i}.nilai}}`, x: 800, y: 900 + i * 110, w: 160, h: 80, size: 34, font: "Anton", weight: 400 }));
    }
  }

  const kesan = (label: string, key: string): Slide => ({
    ...newSlide(`Kesan ${label}`, [
      newText({ ...TITLE, text: "KESAN PESAN", x: 90, y: 180, w: 900, h: 150 }),
      newText({ text: label.toUpperCase(), x: 240, y: 340, w: 600, h: 80, font: "Anton", size: 56, weight: 400, color: "#db2777" }),
      newText({ text: `{{kesan.${key}}}`, x: 196, y: 690, w: 690, h: 756, font: "Lora", size: 32, weight: 700, color: "#52525b", align: "left", valign: "top", lineHeight: 1.35 }),
    ]),
    hideIfEmpty: `kesan.${key}`,
  });

  return [
    newSlide("Cover", [
      newText({ ...TITLE, text: "RAPOT PROGRESS", x: 90, y: 560, w: 900, h: 300, size: 120 }),
      newText({ text: "{{periode}}", x: 90, y: 900, w: 900, h: 90, font: "Anton", size: 64, weight: 400, color: "#db2777" }),
    ]),
    newSlide("Biodata", [
      newImage({ source: "staff", x: 283, y: 758, w: 509, h: 509, shape: "circle" }),
      newText({ text: "{{nama}}", x: 214, y: 1436, w: 653, h: 60, size: 30, weight: 700 }),
      newText({ text: "{{departemen}}", x: 214, y: 1507, w: 653, h: 60, font: "Anton", size: 30, weight: 400 }),
    ]),
    newSlide("Sambutan ketua", [
      newText({ ...TITLE, text: "SAMBUTAN KETUA", x: 90, y: 180, w: 900, h: 150 }),
      newImage({ source: "ketua", x: 330, y: 400, w: 420, h: 520, shape: "rect" }),
      newText({ text: "{{ketua.nama}}\n{{ketua.jabatan}}", x: 290, y: 920, w: 500, h: 120, font: "Anton", size: 34, weight: 400, color: "#db2777" }),
      newText({ text: "{{pengantar}}", x: 206, y: 1088, w: 680, h: 600, font: "Anton", size: 26, weight: 400, color: "#595959", align: "left", valign: "top" }),
    ]),
    newSlide("Spektrum", spektrum),
    newSlide("Rekap nilai", rekap),
    newSlide("Keahlian", keahlian),
    ...config.kesanTypes.map((k) => kesan(k.label, k.key)),
    newSlide("Penutup", [newText({ ...TITLE, text: "TERIMA KASIH", x: 90, y: 760, w: 900, h: 300, size: 120 })]),
  ];
}
