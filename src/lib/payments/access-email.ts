import { locale, type Language } from "../locale";

const entities: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function accessEmail({
  title, test, link, recovery, lifetime, pendingContract, language = "es",
}: {
  language?: Language;
  title?: string;
  test?: boolean;
  pendingContract?: boolean;
  link: URL;
  recovery: URL;
  lifetime: string;
}) {
  const { t } = locale(language === "en" ? "/en" : "/");
  const heading = test
    ? t("Tu compra de prueba está lista", "Your test purchase is ready")
    : pendingContract
      ? t("Confirma tu contrato", "Confirm your agreement")
      : title
        ? t("Tu compra está lista", "Your purchase is ready")
        : t("Recupera tus pedidos", "Recover your orders");
  const agreement = test
    ? t("Licencia de prueba", "Test license")
    : t("Contrato de cesión", "Rights agreement");
  const files = test
    ? t("ZIP del beat y licencia PDF de prueba", "Beat ZIP and test license PDF")
    : t("ZIP del beat y contrato PDF", "Beat ZIP and rights agreement PDF");
  const intro = pendingContract
    ? t(`Confirma tu identidad y acepta el contrato de «${title}» para descargar el ZIP y el PDF.`,
        `Confirm your identity and accept the agreement for “${title}” to download the ZIP and PDF.`)
    : title
      ? t(`Confirma el acceso para descargar los archivos de «${title}».`,
          `Confirm access to download your files for “${title}”.`)
      : t("Confirma el acceso para ver tus pedidos y descargar tus archivos.",
          "Confirm access to view your orders and download your files.");
  const expiry = t(`El enlace caduca en ${lifetime} y se usa una sola vez.`,
                   `This single-use link expires in ${lifetime}.`);
  const windowText = t("Después de confirmar, tendrás 30 minutos para descargar tus archivos.",
                       "After confirming access, you’ll have 30 minutes to download your files.");
  const action = pendingContract ? t("Revisar mi pedido", "Review my order") : t("Acceder a mis archivos", "Access my files");
  const text = [
    "BITXMUSIC", heading, intro, files, link.href, expiry, windowText,
    t("Si el enlace vence o ya lo usaste, solicita uno nuevo en ", "If the link expires or you’ve already used it, request a new one at ") + recovery.href,
  ].join("\n\n");
  const html = brandedEmail(
    recovery,
    heading,
    `${escapeHtml(intro)} ${expiry}`,
    `<p style="margin:16px 0 24px;font-size:16px;line-height:1.6;color:#414545">${escapeHtml(intro)}</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6f6;border-radius:10px">
            <tr><td style="padding:18px 20px;color:#000000;font-size:15px;line-height:1.5">
              <strong style="color:#000000">ZIP</strong> &nbsp; ${t("Paquete del beat", "Beat package")}
            </td></tr>
            <tr><td style="padding:18px 20px;border-top:1px solid #d0d1d1;color:#000000;font-size:15px;line-height:1.5">
              <strong style="color:#000000">PDF</strong> &nbsp; ${agreement}
            </td></tr>
          </table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:26px">
            <tr><td align="center" bgcolor="#000000" style="border-radius:8px">
              <a href="${escapeHtml(link.href)}" style="display:block;padding:17px 12px;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold">${action}</a>
            </td></tr>
          </table>
          <p style="margin:20px 0;font-size:14px;line-height:1.6;color:#414545">
            ${expiry} ${windowText}
          </p>
        </td></tr>
        <tr><td style="border-top:1px solid #d0d1d1;padding:22px 28px;color:#414545;font-size:14px;line-height:1.6">
          ${t("¿El enlace venció o ya lo usaste?", "Has your link expired or already been used?")} <a href="${escapeHtml(recovery.href)}" style="color:#000000;text-decoration:underline">${t("Solicita uno nuevo", "Request a new link")}</a>.`,
    language,
  );
  return { text, html };
}

export function brandedEmail(site: URL, heading: string, preview: string, content: string, language: Language = "es") {
  return `<!doctype html>
<html lang="${language}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${heading} | BITXMUSIC</title></head>
<body style="margin:0;background:#f5f6f6;color:#000000;font-family:Consolas,monospace">
  <div style="display:none;max-height:0;overflow:hidden">${preview}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f5f6f6">
    <tr><td align="center" style="padding:32px 14px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #d0d1d1;border-radius:4px">
        <tr><td style="padding:16px 28px;border-bottom:2px solid #BD77F7;color:#000000">
          <img src="${escapeHtml(new URL("/brand/bitxmusic-logo.png", site).href)}" alt="BITXMUSIC" width="160" height="64" style="display:block;width:160px;height:64px">
        </td></tr>
        <tr><td style="padding:30px 28px 10px">
          <h1 style="margin:0;font-family:Georgia,serif;font-size:32px;line-height:1.2;letter-spacing:-1px;color:#000000">${heading}</h1>
          ${content}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}
