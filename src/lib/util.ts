export function uid(prefix = ""): string {
  const r =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : Math.random().toString(36).slice(2, 18);
  return prefix ? `${prefix}_${r}` : r;
}

/** "Tanggung jawab & Konsistensi" -> "tanggung_jawab_konsistensi" */
export function slugKey(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s]/g, " ")
      .trim()
      .replace(/\s+/g, "_")
      .replace(/_+/g, "_") || "x"
  );
}

/** Normalisasi untuk pencocokan nama/kolom yang longgar. */
export function norm(s: unknown): string {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");
}

export function uniqueKey(base: string, used: Set<string>): string {
  let k = slugKey(base);
  let i = 2;
  while (used.has(k)) k = `${slugKey(base)}_${i++}`;
  used.add(k);
  return k;
}

export function fmtNum(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "-";
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

export function parseNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v).trim().replace(",", ".");
  if (!s || s === "-") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function fileUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http") || path.startsWith("data:") || path.startsWith("blob:")) return path;
  return `/api/files/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export const PERIOD_KIND_LABEL: Record<string, string> = {
  Q1: "Kuartal 1",
  Q2: "Kuartal 2",
  Q3: "Kuartal 3",
  FINAL: "Final",
  LAINNYA: "Lainnya",
};

/** Template pilihan untuk departemen di periode ini (pengaturan periode > pengaturan departemen). */
export function templateIdFor(
  period: { config: { templateMap?: Record<string, string> } } | null | undefined,
  dept: { id: string; template_id: string | null },
): string | null {
  const m = period?.config.templateMap;
  return m?.[dept.id] || m?.["*"] || dept.template_id;
}

/**
 * Template yang dipakai departemen: pilihan departemen, atau (jika belum dipilih)
 * template default = template yang paling pertama dibuat.
 */
export function resolveTemplate<T extends { id: string; created_at: string }>(
  templateId: string | null | undefined,
  templates: T[],
): T | undefined {
  const chosen = templateId ? templates.find((t) => t.id === templateId) : undefined;
  if (chosen) return chosen;
  return [...templates].sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
}
