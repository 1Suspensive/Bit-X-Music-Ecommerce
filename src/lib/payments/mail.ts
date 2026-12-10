import nodemailer from "nodemailer";
import { readEnv } from "../env";
import { requiredEnv, SITE_ORIGIN } from "./config";

export async function sendPurchaseMail(
  to: string,
  subject: string,
  text: string,
  key: string,
) {
  const from = requiredEnv("MAIL_FROM");
  const provider = readEnv("MAIL_PROVIDER") ?? "resend";
  if (provider === "smtp") {
    const port = Number(readEnv("SMTP_PORT") ?? 465);
    const transport = nodemailer.createTransport({
      host: requiredEnv("SMTP_HOST"),
      port,
      secure: port === 465,
      requireTLS: true,
      auth: { user: requiredEnv("SMTP_USER"), pass: requiredEnv("SMTP_PASS") },
      connectionTimeout: 10_000,
      socketTimeout: 15_000,
      greetingTimeout: 10_000,
    });
    await transport.sendMail({
      from,
      to,
      subject,
      text,
      messageId: `<${key}@${new URL(SITE_ORIGIN()).hostname}>`,
    });
    return;
  }
  if (provider !== "resend")
    throw new Error("MAIL_PROVIDER debe ser resend o smtp.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + requiredEnv("RESEND_API_KEY"),
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({ from, to, subject, text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Resend devolvió HTTP ${response.status}.`);
}
