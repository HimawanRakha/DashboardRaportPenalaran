import { authEnabled } from "@/lib/auth-token";
import { supabaseEnabled } from "@/lib/server/db";
import { smtpEnabled } from "@/lib/server/mailer";
import { ok } from "@/lib/server/http";
import { connection } from "next/server";

export async function GET() {
  await connection(); // selalu baca env saat request, jangan diprerender
  return ok({
    storage: supabaseEnabled() ? "supabase" : "local",
    smtp: smtpEnabled(),
    mailFrom: process.env.MAIL_FROM || process.env.SMTP_USER || null,
    auth: authEnabled(),
    vercel: !!process.env.VERCEL,
  });
}
