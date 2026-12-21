import type { NextRequest } from "next/server";
import { db } from "@/lib/server/db";
import { fail, handle, ok } from "@/lib/server/http";
import { upsertScore } from "@/lib/server/scores";
import type { Score, Staff } from "@/lib/types";
import { norm, uid } from "@/lib/util";

type ImportRow = {
  name: string;
  email?: string;
  nilai: Record<string, number>;
  kesan: Record<string, string>;
};

// Import hasil CSV satu departemen. Sel kosong TIDAK menghapus data lama,
// jadi nilai & kesan pesan boleh di-import dari file terpisah.
export async function POST(req: NextRequest) {
  return handle(async () => {
    const { period_id, department_id, rows } = (await req.json()) as {
      period_id: string;
      department_id: string;
      rows: ImportRow[];
    };
    if (!period_id || !department_id || !Array.isArray(rows)) return fail("Data import tidak lengkap");

    const staffList = await db().list<Staff>("staff", { department_id });
    const byName = new Map(staffList.map((s) => [norm(s.name), s]));
    const existingScores = await db().list<Score>("scores", { period_id });
    let created = 0;
    let updated = 0;
    let nilaiChanged = 0;
    let kesanChanged = 0;
    const changedStaff: string[] = [];
    const unchangedStaff: string[] = [];

    for (const r of rows) {
      const name = String(r.name ?? "").trim();
      if (!name) continue;
      let staff = byName.get(norm(name));
      if (!staff) {
        staff = await db().insert<Staff>("staff", {
          id: uid("sta"),
          name,
          email: r.email?.trim() ?? "",
          photo: null,
          department_id,
          active: true,
        });
        byName.set(norm(name), staff);
        created++;
      } else {
        const patch: Record<string, unknown> = {};
        if (r.email?.trim() && r.email.trim() !== staff.email) patch.email = r.email.trim();
        if (!staff.active) patch.active = true;
        if (Object.keys(patch).length) staff = await db().update<Staff>("staff", staff.id, patch);
        updated++;
      }
      const kesan = Object.fromEntries(Object.entries(r.kesan ?? {}).filter(([, v]) => String(v).trim()));
      const old = existingScores.find((s) => s.staff_id === staff!.id);
      const dn = Object.entries(r.nilai ?? {}).filter(([k, v]) => old?.nilai?.[k] !== v).length;
      const dk = Object.entries(kesan).filter(([k, v]) => String(old?.kesan?.[k] ?? "").trim() !== String(v).trim()).length;
      nilaiChanged += dn;
      kesanChanged += dk;
      (dn || dk || !old ? changedStaff : unchangedStaff).push(staff.name);
      await upsertScore({ period_id, staff_id: staff.id, department_id, nilai: r.nilai ?? {}, kesan });
    }
    return ok({ created, updated, nilaiChanged, kesanChanged, changedStaff, unchangedStaff });
  });
}
