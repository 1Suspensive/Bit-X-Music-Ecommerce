import nodemailer from "nodemailer";
import { readEnv } from "../env";
import { createHmac } from "node:crypto";
import { db } from "../db/client";
import { buyerTokens } from "../db/schema";
import { duration, hash, requiredEnv, SITE_ORIGIN, token } from "./config";
import { accessEmail } from "./access-email";
import { locale, type Language } from "../locale";

export async function sendPurchaseMail(
  to: string,
  subject: string,
  text: string,
  key: string,
  html?: string,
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
      html,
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
    body: JSON.stringify({ from, to, subject, text, html }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Resend devolvió HTTP ${response.status}.`);
}

export async function sendAccessLink(
  email: string,
  purchase?: { title: string; reference: string; test?: boolean; pendingContract?: boolean },
  language: Language = "es",
) {
  const { t, href } = locale(language === "en" ? "/en" : "/");
  const value = purchase
    ? createHmac("sha256", requiredEnv("SESSION_SECRET"))
        .update(`bitx:purchase:${purchase.reference}:${email}`)
        .digest("base64url")
    : token();
  const tokenHash = hash(value);
  const minutes = purchase ? 24 * 60 : duration("RECOVERY_TOKEN_TTL_MINUTES", 15, 1, 60);
  const lifetime = purchase ? t("24 horas", "24 hours") : `${minutes} ${t("minutos", "minutes")}`;
  const recovery = new URL(href("/recuperar-pedido"), SITE_ORIGIN());
  const url = new URL(recovery);
  url.searchParams.set("clave", value);
  await db
    .insert(buyerTokens)
    .values({
      tokenHash,
      email,
      kind: "link",
      expiresAt: new Date(Date.now() + minutes * 60_000),
    })
    .onDuplicateKeyUpdate({ set: { tokenHash } });
  const { text, html } = accessEmail({
    title: purchase?.title,
    test: purchase?.test,
    pendingContract: purchase?.pendingContract,
    link: url,
    recovery,
    language,
    lifetime,
  });
  await sendPurchaseMail(
    email,
    purchase
      ? purchase.test
        ? t("Tu compra de prueba en BITXMUSIC", "Your BITXMUSIC test purchase")
        : t("Tu compra en BITXMUSIC", "Your BITXMUSIC purchase")
      : t("Accede a tus pedidos de BITXMUSIC", "Access your BITXMUSIC orders"),
    text,
    `bitx-access-${tokenHash}`,
    html,
  );
}
