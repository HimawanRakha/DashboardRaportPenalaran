/* eslint-disable jsx-a11y/alt-text -- Image dari react-pdf, bukan <img> */
import "server-only";
import path from "path";
import fs from "fs";
import * as fontkit from "fontkit";
import { Document, Font, Image, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/types";
import { FONTS, FONT_KEYS, fitFontSize, nearestWeight, type MeasureText } from "../fonts";
import type { Period, SlideElement, Staff, Template } from "../types";
import { fill, type Ctx } from "../variables";
import { readFile } from "./storage";

// Ukur lebar teks dengan font asli, supaya auto-kecil akurat (react-pdf memotong teks yang tidak muat).
type FkFont = { unitsPerEm: number; layout: (s: string) => { advanceWidth: number } };
const fkCache = new Map<string, FkFont | null>();
const measureText: MeasureText = (text, font, weight, size) => {
  const file = path.join(process.cwd(), "public", "fonts", FONTS[font].file(weight));
  if (!fkCache.has(file)) {
    try {
      fkCache.set(file, fontkit.create(fs.readFileSync(file)) as unknown as FkFont);
    } catch {
      fkCache.set(file, null);
    }
  }
  const f = fkCache.get(file);
  if (!f) return text.length * size * 0.6;
  return (f.layout(text).advanceWidth / f.unitsPerEm) * size;
};

let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  const dir = path.join(process.cwd(), "public", "fonts");
  for (const family of FONT_KEYS) {
    Font.register({
      family,
      fonts: FONTS[family].weights.map((w) => ({ src: path.join(dir, FONTS[family].file(w)), fontWeight: w })),
    });
  }
  // Emoji di kesan pesan (💪✨) dirender sebagai gambar Twemoji
  Font.registerEmojiSource({ format: "png", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/72x72/" });
  // Jangan potong kata dengan tanda hubung
  Font.registerHyphenationCallback((word) => [word]);
  fontsReady = true;
}

type Img = { data: Buffer; format: "png" | "jpg" };
async function loadImg(p: string | null | undefined): Promise<Img | null> {
  if (!p) return null;
  const data = await readFile(p);
  if (!data) return null;
  const isPng = data[0] === 0x89 && data[1] === 0x50;
  return { data, format: isPng ? "png" : "jpg" };
}

export async function renderRaportPdf(opts: {
  template: Template;
  ctx: Ctx;
  staff: Pick<Staff, "photo">;
  period: Pick<Period, "ketua_photo">;
}): Promise<Buffer> {
  registerFonts();
  const { template, ctx } = opts;
  const S = 540 / template.width; // ukuran halaman 540pt lebar (desain 1080px)
  const pageW = template.width * S;
  const pageH = template.height * S;

  // muat semua gambar dulu
  const paths = new Set<string>();
  for (const sl of template.slides) {
    if (sl.background) paths.add(sl.background);
    for (const el of sl.elements) if (el.type === "image" && el.source === "static" && el.src) paths.add(el.src);
  }
  if (opts.staff.photo) paths.add(opts.staff.photo);
  if (opts.period.ketua_photo) paths.add(opts.period.ketua_photo);
  const imgs = new Map<string, Img | null>();
  await Promise.all([...paths].map(async (p) => imgs.set(p, await loadImg(p))));

  const slides = template.slides.filter((sl) => !sl.hideIfEmpty || String(ctx[sl.hideIfEmpty] ?? "").trim());

  const renderEl = (el: SlideElement) => {
    const box: Style = {
      position: "absolute",
      left: el.x * S,
      top: el.y * S,
      width: el.w * S,
      height: el.h * S,
      ...(el.rotate ? { transform: `rotate(${el.rotate}deg)` } : {}),
    };
    if (el.type === "text") {
      const content = fill(el.text, ctx);
      const size = el.autoFit !== false ? fitFontSize(el, el.uppercase ? content.toUpperCase() : content, measureText) : el.size;
      return (
        <View
          key={el.id}
          style={{
            ...box,
            display: "flex",
            flexDirection: "column",
            justifyContent: el.valign === "middle" ? "center" : el.valign === "bottom" ? "flex-end" : "flex-start",
          }}
        >
          <Text
            style={{
              fontFamily: el.font,
              fontWeight: nearestWeight(el.font, el.weight) as Style["fontWeight"],
              fontSize: size * S,
              color: el.color,
              textAlign: el.align,
              lineHeight: el.lineHeight,
              ...(el.uppercase ? { textTransform: "uppercase" } : {}),
            }}
          >
            {content}
          </Text>
        </View>
      );
    }
    if (el.type === "image") {
      const p = el.source === "staff" ? opts.staff.photo : el.source === "ketua" ? opts.period.ketua_photo : el.src;
      const img = p ? imgs.get(p) : null;
      const radius =
        el.shape === "circle" ? (Math.min(el.w, el.h) / 2) * S : el.shape === "rounded" ? (el.radius ?? 24) * S : 0;
      const bw = (el.borderWidth ?? 0) * S;
      return (
        <View
          key={el.id}
          style={{
            ...box,
            borderRadius: radius,
            overflow: "hidden",
            ...(bw ? { borderWidth: bw, borderColor: el.borderColor ?? "#ffffff", borderStyle: "solid" } : {}),
          }}
        >
          {img && (
            <Image
              src={img}
              style={{ width: "100%", height: "100%", objectFit: el.fit, borderRadius: radius }}
            />
          )}
        </View>
      );
    }
    if (el.type === "bar") {
      const v = parseFloat(fill(el.value, ctx).replace(",", "."));
      const pct = Number.isFinite(v) ? Math.max(0, Math.min(1, v / (el.max || 100))) : 0;
      return (
        <View key={el.id} style={{ ...box, backgroundColor: el.track, borderRadius: el.radius * S, overflow: "hidden" }}>
          <View style={{ width: `${pct * 100}%`, height: "100%", backgroundColor: el.color, borderRadius: el.radius * S }} />
        </View>
      );
    }
    // rect
    return (
      <View
        key={el.id}
        style={{
          ...box,
          backgroundColor: el.fill,
          opacity: el.opacity,
          borderRadius: el.radius * S,
          ...(el.borderWidth ? { borderWidth: el.borderWidth * S, borderColor: el.borderColor, borderStyle: "solid" } : {}),
        }}
      />
    );
  };

  const doc = (
    <Document title={`Raport ${ctx.nama}`} author="Dashboard Raport">
      {slides.map((sl) => {
        const bg = sl.background ? imgs.get(sl.background) : null;
        return (
          <Page key={sl.id} size={[pageW, pageH]} style={{ position: "relative", backgroundColor: "#ffffff" }}>
            {bg && <Image src={bg} style={{ position: "absolute", left: 0, top: 0, width: pageW, height: pageH }} />}
            {sl.elements.filter((el) => !el.showIf || String(ctx[el.showIf] ?? "").trim()).map(renderEl)}
          </Page>
        );
      })}
    </Document>
  );
  return renderToBuffer(doc);
}
