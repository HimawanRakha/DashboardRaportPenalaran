import "server-only";
import { db } from "./db";
import type { Department, Period, Score, Staff, Template } from "../types";
import { buildContext } from "../variables";
import { resolveTemplate, templateIdFor } from "../util";

export class UserError extends Error {}

export async function loadRaport(periodId: string, staffId: string, templateId?: string | null) {
  const [period, staff] = await Promise.all([
    db().get<Period>("periods", periodId),
    db().get<Staff>("staff", staffId),
  ]);
  if (!period) throw new UserError("Periode tidak ditemukan");
  if (!staff) throw new UserError("Staff tidak ditemukan");
  const score = (await db().list<Score>("scores", { period_id: periodId, staff_id: staffId }))[0];
  // pakai departemen saat dinilai (riwayat), jika tidak ada pakai departemen sekarang
  const deptId = score?.department_id || staff.department_id;
  const dept = await db().get<Department>("departments", deptId);
  if (!dept) throw new UserError("Departemen tidak ditemukan");
  let template: Template | null | undefined = templateId ? await db().get<Template>("templates", templateId) : null;
  if (!template) template = resolveTemplate(templateIdFor(period, dept), await db().list<Template>("templates"));
  if (!template) throw new UserError("Belum ada template raport. Buat atau import template dulu.");
  const ctx = buildContext(period, dept, staff, score);
  return { period, staff, dept, score, template, ctx };
}

export function pdfFileName(name: string) {
  return `Raport_${name.replace(/[<>:"/\\|?*]/g, "").trim()}.pdf`;
}
