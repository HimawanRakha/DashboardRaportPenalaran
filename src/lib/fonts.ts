import type { FontKey, TextEl } from "./types";

export const FONTS: Record<FontKey, { weights: number[]; file: (w: number) => string }> = {
  Poppins: { weights: [400, 600, 700], file: (w) => `poppins-latin-${w}-normal.woff` },
  Montserrat: { weights: [400, 700, 800], file: (w) => `montserrat-latin-${w}-normal.woff` },
  Anton: { weights: [400], file: () => `anton-latin-400-normal.woff` },
  "Bebas Neue": { weights: [400], file: () => `bebas-neue-latin-400-normal.woff` },
  Lora: { weights: [400, 700], file: (w) => `lora-latin-${w}-normal.woff` },
};

export const FONT_KEYS = Object.keys(FONTS) as FontKey[];

export function nearestWeight(font: FontKey, w: number) {
  const ws = FONTS[font]?.weights ?? [400];
  return ws.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));
}

// Perkiraan lebar rata-rata huruf (dalam em) per font, dipakai untuk auto-kecilkan teks.
const AVG_CHAR: Record<FontKey, number> = {
  Poppins: 0.56,
  Montserrat: 0.56,
  Anton: 0.42,
  "Bebas Neue": 0.4,
  Lora: 0.5,
};

/** Lebar teks (px) pada ukuran font tertentu; diisi pengukur font asli (server: fontkit, browser: canvas). */
export type MeasureText = (text: string, font: FontKey, weight: number, size: number) => number;

type FitEl = Pick<TextEl, "font" | "size" | "lineHeight" | "w" | "h"> & { weight?: number };

/** Kecilkan ukuran font sampai teks muat di kotak (sama di preview & PDF). */
export function fitFontSize(el: FitEl, text: string, measure?: MeasureText): number {
  let size = el.size;
  const min = Math.max(6, el.size * 0.35);
  const weight = nearestWeight(el.font, el.weight ?? 400);
  // perkiraan kasar bila tidak ada pengukur (huruf tebal lebih lebar)
  const avg = (AVG_CHAR[el.font] ?? 0.55) * (weight >= 700 ? 1.12 : weight >= 600 ? 1.06 : 1);
  const width = (s: string, sz: number) => (measure ? measure(s, el.font, weight, sz) : s.length * sz * avg);
  const maxW = el.w * 0.97; // sedikit ruang aman
  const fits = (sz: number) => {
    let lines = 0;
    for (const para of text.split("\n")) {
      let cur = "";
      let l = 1;
      for (const word of para.split(/\s+/).filter(Boolean)) {
        if (width(word, sz) > maxW) return false; // satu kata pun tidak muat
        const next = cur ? cur + " " + word : word;
        if (cur && width(next, sz) > maxW) {
          l++;
          cur = word;
        } else cur = next;
      }
      lines += l;
    }
    return lines * sz * el.lineHeight <= el.h;
  };
  while (size > min && !fits(size)) size *= 0.95;
  return Math.round(Math.max(size, min) * 10) / 10;
}
