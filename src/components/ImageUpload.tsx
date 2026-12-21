"use client";
/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { prepareImage, PHOTO_OPTS } from "@/lib/client/image";
import { fileUrl } from "@/lib/util";
import { toast } from "./ui";

export function ImageUpload({
  value,
  onChange,
  folder,
  opts = PHOTO_OPTS,
  className = "h-28 w-28",
  round,
}: {
  value: string | null;
  onChange: (path: string | null) => void;
  folder: "staff" | "ketua" | "slides" | "images";
  opts?: Parameters<typeof prepareImage>[1];
  className?: string;
  round?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const url = fileUrl(value);
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        className={`${className} relative shrink-0 overflow-hidden border border-dashed border-zinc-300 bg-zinc-50 text-xs text-zinc-400 hover:border-brand-400 ${round ? "rounded-full" : "rounded-lg"}`}
        onClick={() => ref.current?.click()}
      >
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : busy ? "Upload…" : "+ Upload"}
      </button>
      <div className="flex flex-col gap-1">
        <button type="button" className="btn-secondary py-1 text-xs" disabled={busy} onClick={() => ref.current?.click()}>
          {busy ? "Mengupload…" : value ? "Ganti" : "Pilih gambar"}
        </button>
        {value && (
          <button type="button" className="btn-ghost py-1 text-xs text-red-600" onClick={() => onChange(null)}>
            Hapus
          </button>
        )}
      </div>
      <input
        ref={ref}
        type="file"
        accept="image/*,.heic,.heif"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setBusy(true);
          try {
            const blob = await prepareImage(f, opts);
            onChange(await api.upload(blob, folder));
          } catch (err) {
            toast(`Gagal upload: ${(err as Error).message}`, "err");
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
