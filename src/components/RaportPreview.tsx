"use client";
import type { Department, Period, Score, Staff, Template } from "@/lib/types";
import { buildContext } from "@/lib/variables";
import { checkCompleteness } from "@/lib/scoring";
import { SlideView } from "./SlideView";
import { Badge, Modal } from "./ui";

export function RaportPreview({
  open,
  onClose,
  period,
  dept,
  staff,
  score,
  template,
  onPrev,
  onNext,
  onSend,
  sentAt,
}: {
  open: boolean;
  onClose: () => void;
  period: Period;
  dept: Department;
  staff: Staff | null;
  score: Score | undefined;
  template: Template | null;
  onPrev?: () => void;
  onNext?: () => void;
  onSend?: () => void;
  sentAt?: string | null;
}) {
  if (!staff) return null;
  const ctx = buildContext(period, dept, staff, score);
  const c = checkCompleteness(period, dept, staff, score);
  const slides = template?.slides.filter((sl) => !sl.hideIfEmpty || String(ctx[sl.hideIfEmpty] ?? "").trim()) ?? [];
  const pdfUrl = `/api/raport?period=${period.id}&staff=${staff.id}`;
  return (
    <Modal open={open} onClose={onClose} title={`Raport ${staff.name}`} wide>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {c.ready ? <Badge tone="green">Data lengkap</Badge> : <Badge tone="red">Belum lengkap</Badge>}
          {c.missingValues.length > 0 && <Badge tone="red">Nilai kosong: {c.missingValues.join(", ")}</Badge>}
          {c.missingKesan.map((k) => <Badge key={k} tone="red">Kesan {k} kosong</Badge>)}
          {c.missingEmail && <Badge tone="red">Email kosong</Badge>}
          {c.missingPhoto && <Badge tone="amber">Foto belum ada</Badge>}
          {sentAt && <Badge tone="blue">Terkirim {new Date(sentAt).toLocaleString("id-ID")}</Badge>}
        </div>
        <div className="flex gap-2">
          {onPrev && <button className="btn-secondary" onClick={onPrev}>← Sebelumnya</button>}
          {onNext && <button className="btn-secondary" onClick={onNext}>Berikutnya →</button>}
          <a className="btn-secondary" href={pdfUrl} target="_blank" rel="noreferrer">Buka PDF</a>
          {onSend && (
            <button className="btn-primary" disabled={c.missingEmail} onClick={onSend}>
              {sentAt ? "Kirim ulang" : "Kirim email"}
            </button>
          )}
        </div>
      </div>
      {!template ? (
        <p className="text-sm text-red-600">Departemen ini belum punya template.</p>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {slides.map((sl) => (
            <SlideView
              key={sl.id}
              slide={sl}
              ctx={ctx}
              width={template.width}
              height={template.height}
              scale={0.28}
              photos={{ staff: staff.photo, ketua: period.ketua_photo }}
            />
          ))}
        </div>
      )}
      <p className="mt-2 text-xs text-zinc-400">Preview cepat. Untuk hasil persis seperti yang dikirim, klik &quot;Buka PDF&quot;.</p>
    </Modal>
  );
}
