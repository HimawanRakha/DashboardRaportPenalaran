import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

export function smtpEnabled() {
  return !!(process.env.SMTP_USER && process.env.SMTP_PASS);
}

let transporter: Transporter | null = null;
function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Kirim email. Jika SMTP belum diatur, hanya disimulasikan (tidak benar-benar terkirim). */
export async function sendMail(opts: {
  to: string;
  subject: string;
  body: string;
  attachment?: { filename: string; content: Buffer };
}): Promise<"sent" | "simulated"> {
  if (!smtpEnabled()) return "simulated";
  const fromName = process.env.MAIL_FROM_NAME || "Raport UKM";
  const from = process.env.MAIL_FROM || process.env.SMTP_USER!;
  await getTransporter().sendMail({
    from: `"${fromName}" <${from}>`,
    to: opts.to,
    subject: opts.subject,
    text: opts.body,
    html: `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6">${escapeHtml(opts.body).replace(/\n/g, "<br>")}</div>`,
    attachments: opts.attachment
      ? [{ filename: opts.attachment.filename, content: opts.attachment.content, contentType: "application/pdf" }]
      : [],
  });
  return "sent";
}
