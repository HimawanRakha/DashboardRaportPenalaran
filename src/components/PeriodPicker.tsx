"use client";
import type { Period } from "@/lib/types";

export function sortPeriods(ps: Period[]) {
  return [...ps].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function defaultPeriodId(ps: Period[]): string | null {
  const saved = typeof window !== "undefined" ? localStorage.getItem("periodId") : null;
  if (saved && ps.some((p) => p.id === saved)) return saved;
  return ps.find((p) => p.is_active)?.id ?? sortPeriods(ps)[0]?.id ?? null;
}

export function PeriodPicker({
  periods,
  value,
  onChange,
}: {
  periods: Period[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <select
      className="input w-auto min-w-56"
      value={value ?? ""}
      onChange={(e) => {
        localStorage.setItem("periodId", e.target.value);
        onChange(e.target.value);
      }}
    >
      {sortPeriods(periods).map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
          {p.is_active ? " (aktif)" : ""}
        </option>
      ))}
    </select>
  );
}
