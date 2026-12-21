import type { NextRequest } from "next/server";
import { fail } from "@/lib/server/http";
import { renderRaportPdf } from "@/lib/server/pdf";
import { loadRaport, pdfFileName, UserError } from "@/lib/server/raport";

export const maxDuration = 60;

// GET /api/raport?period=..&staff=..[&download=1]  -> file PDF raport
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  try {
    const r = await loadRaport(sp.get("period") ?? "", sp.get("staff") ?? "", sp.get("template"));
    const pdf = await renderRaportPdf({ template: r.template, ctx: r.ctx, staff: r.staff, period: r.period });
    const name = pdfFileName(r.staff.name);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${sp.get("download") ? "attachment" : "inline"}; filename="${encodeURIComponent(name)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof UserError) return fail(e.message, 400);
    console.error(e);
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}
