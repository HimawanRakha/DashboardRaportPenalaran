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

/** Kecilkan ukuran font sampai teks muat di kotak (sama di preview & PDF). */
export function fitFontSize(el: Pick<TextEl, "font" | "size" | "lineHeight" | "w" | "h">, text: string): number {
  let size = el.size;
  const min = Math.max(8, el.size * 0.45);
  const avg = AVG_CHAR[el.font] ?? 0.55;
  const fits = (s: number) => {
    const perLine = Math.max(1, Math.floor(el.w / (s * avg)));
    let lines = 0;
    for (const para of text.split("\n")) {
      // bungkus per kata
      let cur = 0;
      let l = 1;
      for (const word of para.split(/\s+/)) {
        const len = word.length + (cur ? 1 : 0);
        if (cur + len > perLine && cur > 0) {
          l++;
          cur = word.length;
        } else cur += len;
      }
      lines += l;
    }
    return lines * s * el.lineHeight <= el.h;
  };
  while (size > min && !fits(size)) size *= 0.94;
  return Math.round(size * 10) / 10;
}
