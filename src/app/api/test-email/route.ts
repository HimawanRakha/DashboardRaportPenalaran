import type { NextRequest } from "next/server";
import { fail, handle, ok } from "@/lib/server/http";
import { sendMail, smtpEnabled } from "@/lib/server/mailer";

export async function POST(req: NextRequest) {
  return handle(async () => {
    const { to } = await req.json();
    if (!/^\S+@\S+\.\S+$/.test(to || "")) return fail("Email tujuan tidak valid");
    if (!smtpEnabled()) return fail("SMTP belum diatur (SMTP_USER & SMTP_PASS)");
    await sendMail({ to, subject: "Tes email Dashboard Raport", body: "Halo! Jika email ini sampai, pengaturan SMTP sudah benar. ✅" });
    return ok({ ok: true });
  });
}
