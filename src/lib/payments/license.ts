import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { pipeline } from "node:stream/promises";
import PDFDocument from "pdfkit";
import { resolvePrivateMedia } from "../storage";
import { SITE_ORIGIN, token } from "./config";
import { contractLanguage, contractPrefix, requiresAcceptance } from "./contract";

export async function saveLicense(
  order: {
    publicToken: string;
    buyerName: string;
    paidAt: Date;
    licenseTerms: string;
    test?: boolean;
  },
  title: string,
) {
  if (requiresAcceptance(order.licenseTerms)) throw new Error("Falta la aceptación del contrato.");
  const language = contractLanguage(order.licenseTerms);
  const english = language === "en";
  const label = english ? "Exclusive rights agreement" : order.test
    ? "Licencia de prueba"
    : order.licenseTerms.startsWith(contractPrefix)
      ? "Contrato de cesión exclusiva"
      : "Licencia comercial exclusiva";
  const relative = `licenses/${order.publicToken}.pdf`;
  const target = resolvePrivateMedia(relative);
  if (
    await stat(target).then(
      (file) => file.isFile(),
      () => false,
    )
  )
    return relative;
  await mkdir(dirname(target), { recursive: true });
  const temporary = target + "." + token() + ".tmp";
  const pdf = new PDFDocument({
    size: "LETTER",
    margin: 60,
    lang: language,
    info: { Title: label, Author: "BITXMUSIC" },
  });
  const written = pipeline(
    pdf,
    createWriteStream(temporary, { flags: "wx", mode: 0o600 }),
  );
  try {
    pdf
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor("#414545")
      .text("BITXMUSIC");
    pdf.moveDown().font("Times-Bold").fontSize(25).fillColor("#000000").text(label);
    pdf.moveDown().font("Helvetica").fontSize(11).text(`Beat: ${title}`);
    pdf.text(`${english ? "Buyer" : "Titular"}: ${order.buyerName}`);
    pdf.text(`${english ? "Order" : "Pedido"}: ${order.publicToken}`);
    pdf.text(`${english ? "Purchase date" : "Fecha de compra"}: ${order.paidAt.toISOString().slice(0, 10)}`);
    if (english) {
      pdf.moveDown(0.5).fontSize(10).text("English translation for reference. Original agreement in Spanish.", {
        link: new URL("/licencia", SITE_ORIGIN()).href, underline: true,
      }).fontSize(11);
    }
    pdf.moveDown();
    for (const paragraph of order.licenseTerms.split("\n\n")) {
      const [heading, ...lines] = paragraph.split("\n");
      if (lines.length) pdf.font("Helvetica-Bold").text(heading);
      pdf.font("Helvetica").text(lines.length ? lines.join("\n") : heading, { lineGap: 3 });
      pdf.moveDown(0.65);
    }
    pdf.end();
    await written;
    await rename(temporary, target);
  } catch (error) {
    pdf.destroy();
    await written.catch(() => {});
    await rm(temporary, { force: true });
    throw error;
  }
  return relative;
}
