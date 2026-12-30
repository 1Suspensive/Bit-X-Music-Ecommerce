import nodemailer from "nodemailer";
import { readEnv } from "../env";
import { createHmac } from "node:crypto";
import { db } from "../db/client";
import { buyerTokens } from "../db/schema";
import { duration, hash, requiredEnv, SITE_ORIGIN, token } from "./config";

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

export async function sendAccessLink(
  email: string,
  purchase?: { title: string; reference: string; test?: boolean },
) {
  const value = purchase
    ? createHmac("sha256", requiredEnv("SESSION_SECRET"))
        .update(`bitx:purchase:${purchase.reference}:${email}`)
        .digest("base64url")
    : token();
  const tokenHash = hash(value);
  const minutes = purchase ? 24 * 60 : duration("RECOVERY_TOKEN_TTL_MINUTES", 15, 1, 60);
  const lifetime = purchase ? "24 horas" : `${minutes} minutos`;
  const url = new URL("/recuperar-pedido", SITE_ORIGIN());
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
  const intro = purchase
    ? `${purchase.test ? "Compra de prueba" : "Compra confirmada"} de «${purchase.title}». Confirma el acceso para descargar tu ZIP y la licencia PDF${purchase.test ? " de prueba" : ""}.`
    : "Confirma el acceso a tus pedidos.";
  await sendPurchaseMail(
    email,
    purchase
      ? purchase.test
        ? "Tu compra de prueba en BITX MUSIC"
        : "Tu compra en BITX MUSIC"
      : "Accede a tus pedidos de BITX MUSIC",
    `${intro}\n\n${url}\n\nEl enlace caduca en ${lifetime} y se usa una sola vez. Puedes pedir otro en ${new URL("/recuperar-pedido", SITE_ORIGIN())}.`,
    `bitx-access-${tokenHash}`,
  );
}
