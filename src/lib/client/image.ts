"use client";

/** Ubah file gambar (JPG/PNG/HEIC/WebP) jadi JPEG/PNG yang sudah dikecilkan.
 *  Orientasi foto HP otomatis dibetulkan. */
export async function prepareImage(
  file: Blob,
  opts: { maxW: number; maxH: number; square?: boolean; png?: boolean; quality?: number },
): Promise<Blob> {
  let src: Blob = file;
  const name = (file as File).name?.toLowerCase() ?? "";
  if (file.type.includes("heic") || file.type.includes("heif") || /\.(heic|heif)$/.test(name)) {
    const heic2any = (await import("heic2any")).default;
    src = (await heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 })) as Blob;
  }
  const bmp = await createImageBitmap(src, { imageOrientation: "from-image" });
  let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height;
  if (opts.square) {
    const side = Math.min(sw, sh);
    sx = (sw - side) / 2;
    sy = (sh - side) / 2;
    sw = sh = side;
  }
  const scale = Math.min(1, opts.maxW / sw, opts.maxH / sh);
  const w = Math.round(sw * scale);
  const h = Math.round(sh * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  if (!opts.png) {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
  }
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
  bmp.close();
  return new Promise((res, rej) =>
    canvas.toBlob(
      (b) => (b ? res(b) : rej(new Error("Gagal memproses gambar"))),
      opts.png ? "image/png" : "image/jpeg",
      opts.quality ?? 0.88,
    ),
  );
}

export const PHOTO_OPTS = { maxW: 900, maxH: 1200 } as const;
export const BG_OPTS = { maxW: 1080, maxH: 1920, quality: 0.85 } as const;
