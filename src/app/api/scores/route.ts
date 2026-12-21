import type { NextRequest } from "next/server";
import { fail, handle, ok } from "@/lib/server/http";
import { getStaff, upsertScore } from "@/lib/server/scores";

// Simpan nilai / kesan satu staff (dipakai saat edit langsung di tabel).
export async function PUT(req: NextRequest) {
  return handle(async () => {
    const b = await req.json();
    if (!b.period_id || !b.staff_id) return fail("period_id dan staff_id wajib");
    const staff = await getStaff(b.staff_id);
    if (!staff) return fail("Staff tidak ditemukan", 404);
    return ok(
      await upsertScore({
        period_id: b.period_id,
        staff_id: b.staff_id,
        department_id: staff.department_id,
        nilai: b.nilai,
        kesan: b.kesan,
      }),
    );
  });
}
