import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { pipeline } from "node:stream/promises";
import PDFDocument from "pdfkit";
import { resolvePrivateMedia } from "../storage";
import { token } from "./config";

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
  const label = order.test
    ? "Licencia de prueba"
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
    lang: "es",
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
    pdf.text(`Titular: ${order.buyerName}`);
    pdf.text(`Pedido: ${order.publicToken}`);
    pdf.text(`Fecha de compra: ${order.paidAt.toISOString().slice(0, 10)}`);
    pdf.moveDown().text(order.licenseTerms, { lineGap: 4 });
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
