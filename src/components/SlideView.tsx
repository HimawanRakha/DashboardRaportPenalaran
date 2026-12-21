"use client";
/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, ReactNode } from "react";
import { fitFontSize, nearestWeight, type MeasureText } from "@/lib/fonts";

let ctx2d: CanvasRenderingContext2D | null = null;
const measureText: MeasureText = (text, font, weight, size) => {
  if (typeof document === "undefined") return text.length * size * 0.6;
  ctx2d ??= document.createElement("canvas").getContext("2d");
  if (!ctx2d) return text.length * size * 0.6;
  ctx2d.font = `${weight} ${size}px "${font}"`;
  return ctx2d.measureText(text).width;
};
import type { Slide, SlideElement } from "@/lib/types";
import { fileUrl } from "@/lib/util";
import { fill, type Ctx } from "@/lib/variables";

export type Photos = { staff?: string | null; ketua?: string | null };

export function ElementView({ el, ctx, scale, photos }: { el: SlideElement; ctx: Ctx; scale: number; photos: Photos }) {
  const box: CSSProperties = {
    position: "absolute",
    left: el.x * scale,
    top: el.y * scale,
    width: el.w * scale,
    height: el.h * scale,
    transform: el.rotate ? `rotate(${el.rotate}deg)` : undefined,
  };
  if (el.type === "text") {
    const content = fill(el.text, ctx);
    const size = el.autoFit !== false ? fitFontSize(el, el.uppercase ? content.toUpperCase() : content, measureText) : el.size;
    return (
      <div
        style={{
          ...box,
          display: "flex",
          flexDirection: "column",
          justifyContent: el.valign === "middle" ? "center" : el.valign === "bottom" ? "flex-end" : "flex-start",
          overflow: "visible",
        }}
      >
        <div
          style={{
            fontFamily: `"${el.font}"`,
            fontWeight: nearestWeight(el.font, el.weight),
            fontSize: size * scale,
            color: el.color,
            textAlign: el.align,
            lineHeight: el.lineHeight,
            textTransform: el.uppercase ? "uppercase" : undefined,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          {content}
        </div>
      </div>
    );
  }
  if (el.type === "image") {
    const p = el.source === "staff" ? photos.staff : el.source === "ketua" ? photos.ketua : el.src;
    const url = fileUrl(p);
    const radius =
      el.shape === "circle" ? "50%" : el.shape === "rounded" ? (el.radius ?? 24) * scale : 0;
    return (
      <div
        style={{
          ...box,
          borderRadius: radius,
          overflow: "hidden",
          border: el.borderWidth ? `${el.borderWidth * scale}px solid ${el.borderColor ?? "#fff"}` : undefined,
          background: url ? undefined : "repeating-linear-gradient(45deg,#e4e4e7,#e4e4e7 6px,#f4f4f5 6px,#f4f4f5 12px)",
        }}
      >
        {url ? (
          <img src={url} alt="" draggable={false} style={{ width: "100%", height: "100%", objectFit: el.fit }} />
        ) : (
          <div className="flex h-full items-center justify-center text-center text-zinc-500" style={{ fontSize: Math.max(9, 28 * scale) }}>
            {el.source === "staff" ? "Foto staff" : el.source === "ketua" ? "Foto ketua" : "Gambar"}
          </div>
        )}
      </div>
    );
  }
  if (el.type === "bar") {
    const v = parseFloat(fill(el.value, ctx).replace(",", "."));
    const pct = Number.isFinite(v) ? Math.max(0, Math.min(1, v / (el.max || 100))) : 0;
    return (
      <div style={{ ...box, background: el.track, borderRadius: el.radius * scale, overflow: "hidden" }}>
        <div style={{ width: `${pct * 100}%`, height: "100%", background: el.color, borderRadius: el.radius * scale }} />
      </div>
    );
  }
  return (
    <div
      style={{
        ...box,
        background: el.fill,
        opacity: el.opacity,
        borderRadius: el.radius * scale,
        border: el.borderWidth ? `${el.borderWidth * scale}px solid ${el.borderColor}` : undefined,
      }}
    />
  );
}

export function SlideView({
  slide,
  ctx,
  width,
  height,
  scale,
  photos,
  children,
}: {
  slide: Slide;
  ctx: Ctx;
  width: number;
  height: number;
  scale: number;
  photos: Photos;
  children?: ReactNode;
}) {
  const bg = fileUrl(slide.background);
  return (
    <div
      className="relative overflow-hidden bg-white shadow-sm"
      style={{ width: width * scale, height: height * scale, flexShrink: 0 }}
    >
      {bg && (
        <img src={bg} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none" />
      )}
      {slide.elements
        .filter((el) => !el.showIf || String(ctx[el.showIf] ?? "").trim())
        .map((el) => (
          <ElementView key={el.id} el={el} ctx={ctx} scale={scale} photos={photos} />
        ))}
      {children}
    </div>
  );
}
