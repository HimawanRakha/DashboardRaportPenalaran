import "server-only";
import { db } from "./db";
import type { Score, Staff } from "../types";
import { uid } from "../util";

/** Gabungkan nilai/kesan baru ke skor yang ada (nilai null = hapus, undefined = biarkan). */
export async function upsertScore(input: {
  period_id: string;
  staff_id: string;
  department_id: string;
  nilai?: Record<string, number | null>;
  kesan?: Record<string, string>;
}): Promise<Score> {
  const existing = (await db().list<Score>("scores", { period_id: input.period_id, staff_id: input.staff_id }))[0];
  const now = new Date().toISOString();
  if (existing) {
    const nilai = { ...existing.nilai, ...(input.nilai ?? {}) };
    for (const k of Object.keys(nilai)) if (nilai[k] === null) delete nilai[k];
    return db().update<Score>("scores", existing.id, {
      nilai,
      kesan: { ...existing.kesan, ...(input.kesan ?? {}) },
      department_id: input.department_id,
      updated_at: now,
    });
  }
  const nilai = { ...(input.nilai ?? {}) };
  for (const k of Object.keys(nilai)) if (nilai[k] === null) delete nilai[k];
  return db().insert<Score>("scores", {
    id: uid("sco"),
    period_id: input.period_id,
    staff_id: input.staff_id,
    department_id: input.department_id,
    nilai,
    kesan: input.kesan ?? {},
    updated_at: now,
  });
}

export async function getStaff(id: string) {
  return db().get<Staff>("staff", id);
}
