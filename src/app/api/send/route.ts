import type { NextRequest } from "next/server";
import { db } from "@/lib/server/db";
import { fail, ok } from "@/lib/server/http";
import { sendMail } from "@/lib/server/mailer";
import { renderRaportPdf } from "@/lib/server/pdf";
import { loadRaport, pdfFileName, UserError } from "@/lib/server/raport";
import { checkCompleteness } from "@/lib/scoring";
import { fill } from "@/lib/variables";
import { uid } from "@/lib/util";

export const maxDuration = 60;

// POST { period_id, staff_id, force? } -> buat PDF lalu kirim ke email staff
export async function POST(req: NextRequest) {
  const { period_id, staff_id, force } = await req.json();
  let r: Awaited<ReturnType<typeof loadRaport>>;
  try {
    r = await loadRaport(period_id, staff_id);
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), e instanceof UserError ? 400 : 500);
  }

  const c = checkCompleteness(r.period, r.dept, r.staff, r.score);
  if (c.missingEmail) return fail(`Email ${r.staff.name} kosong / tidak valid`);
  if (!c.ready && !force) {
    return fail(`Data ${r.staff.name} belum lengkap: ${[...c.missingValues, ...c.missingKesan.map((k) => "kesan " + k)].join(", ")}`);
  }

  const log = { id: uid("log"), period_id, staff_id, department_id: r.dept.id, recipient: r.staff.email };
  try {
    const pdf = await renderRaportPdf({ template: r.template, ctx: r.ctx, staff: r.staff, period: r.period });
    const status = await sendMail({
      to: r.staff.email,
      subject: fill(r.period.email_subject, r.ctx),
      body: fill(r.period.email_body, r.ctx),
      attachment: { filename: pdfFileName(r.staff.name), content: pdf },
    });
    return ok(await db().insert("email_logs", { ...log, status, error: null }));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(e);
    await db().insert("email_logs", { ...log, status: "failed", error: msg }).catch(() => undefined);
    return fail(`Gagal kirim ke ${r.staff.email}: ${msg}`, 500);
  }
}
