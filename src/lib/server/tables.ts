import "server-only";
import { db } from "./db";
import { deleteFile } from "./storage";
import type { Period, Staff, TableName } from "../types";
import { DEFAULT_CONFIG, DEFAULT_EMAIL_BODY, DEFAULT_EMAIL_SUBJECT, DEFAULT_PENGANTAR } from "../scoring";
import { uid } from "../util";

/** Kolom yang boleh ditulis lewat API generik. */
export const WRITABLE: Partial<Record<TableName, readonly string[]>> = {
  periods: [
    "name", "kind", "year", "is_active", "config", "pengantar", "ketua_nama",
    "ketua_jabatan", "ketua_photo", "email_subject", "email_body",
  ],
  departments: ["name", "label", "template_id", "attributes", "sort"],
  staff: ["name", "email", "photo", "department_id", "active"],
  templates: ["name", "width", "height", "slides"],
};

export const READABLE: readonly TableName[] = ["periods", "departments", "staff", "scores", "templates", "email_logs"];

export async function beforeInsert(table: TableName, row: Record<string, unknown>) {
  row.id = uid(table.slice(0, 3));
  if (table === "periods") {
    const all = await db().list<Period>("periods");
    const latest = all.sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    // periode baru menyalin pengaturan periode terakhir (atribut, kesan, pengantar, ketua, email)
    // salin pengaturan periode terakhir, kecuali template khusus periode (mis. template FINAL)
    row.config ??= latest?.config ? { ...latest.config, templateMap: undefined } : DEFAULT_CONFIG;
    row.pengantar ??= latest?.pengantar ?? DEFAULT_PENGANTAR;
    row.ketua_nama ??= latest?.ketua_nama ?? "";
    row.ketua_jabatan ??= latest?.ketua_jabatan ?? "Ketua UKM";
    row.ketua_photo ??= latest?.ketua_photo ?? null;
    row.email_subject ??= latest?.email_subject ?? DEFAULT_EMAIL_SUBJECT;
    row.email_body ??= latest?.email_body ?? DEFAULT_EMAIL_BODY;
    row.kind ??= "Q1";
    row.year ??= String(new Date().getFullYear());
    row.is_active = row.is_active === true || all.length === 0;
    if (row.is_active) await deactivateOthers(null);
  }
  if (table === "departments") {
    row.label ??= String(row.name ?? "").toUpperCase();
    row.attributes ??= [];
    row.template_id ??= null;
    row.sort ??= Date.now() % 100000;
  }
  if (table === "staff") {
    row.email ??= "";
    row.photo ??= null;
    row.active ??= true;
  }
  if (table === "templates") {
    row.width ??= 1080;
    row.height ??= 1920;
    row.slides ??= [];
    row.updated_at = new Date().toISOString();
  }
  return row;
}

export async function beforeUpdate(table: TableName, id: string, patch: Record<string, unknown>) {
  if (table === "periods" && patch.is_active === true) await deactivateOthers(id);
  if (table === "templates") patch.updated_at = new Date().toISOString();
  return patch;
}

async function deactivateOthers(exceptId: string | null) {
  const active = await db().list<Period>("periods", { is_active: true });
  for (const p of active) if (p.id !== exceptId) await db().update("periods", p.id, { is_active: false });
}

export async function beforeDelete(table: TableName, id: string) {
  if (table === "staff") {
    const s = await db().get<Staff>("staff", id);
    await deleteFile(s?.photo);
  }
  if (table === "templates") {
    const used = await db().list<{ id: string }>("departments", { template_id: id });
    for (const d of used) await db().update("departments", d.id, { template_id: null });
  }
}
