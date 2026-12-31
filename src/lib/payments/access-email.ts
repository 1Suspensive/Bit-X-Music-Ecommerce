const entities: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function accessEmail({
  title, test, link, recovery, lifetime, pendingContract,
}: {
  title?: string;
  test?: boolean;
  pendingContract?: boolean;
  link: URL;
  recovery: URL;
  lifetime: string;
}) {
  const heading = test ? "Tu compra de prueba está lista"
    : pendingContract ? "Confirma tu contrato" : title ? "Tu compra está lista" : "Recupera tus pedidos";
  const files = test ? "ZIP del beat y licencia PDF de prueba" : "ZIP del beat y contrato PDF";
  const intro = pendingContract
    ? `Confirma tu identidad y acepta el contrato de «${title}» para descargar el ZIP y el PDF.`
    : title
    ? `Confirma el acceso para descargar los archivos de «${title}».`
    : "Confirma el acceso para ver tus pedidos y descargar tus archivos.";
  const expiry = `El enlace caduca en ${lifetime} y se usa una sola vez.`;
  const text = [
    "BITXMUSIC", heading, intro, files, link.href, expiry,
    "Después de confirmar, tendrás 30 minutos para descargar tus archivos.",
    "Si el enlace vence o ya lo usaste, solicita uno nuevo en " + recovery.href,
  ].join("\n\n");
  const html = brandedEmail(
    recovery,
    heading,
    `${escapeHtml(intro)} ${expiry}`,
    `<p style="margin:16px 0 24px;font-size:16px;line-height:1.6;color:#414545">${escapeHtml(intro)}</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6f6;border-radius:10px">
            <tr><td style="padding:18px 20px;color:#000000;font-size:15px;line-height:1.5">
              <strong style="color:#000000">ZIP</strong> &nbsp; Paquete del beat
            </td></tr>
            <tr><td style="padding:18px 20px;border-top:1px solid #d0d1d1;color:#000000;font-size:15px;line-height:1.5">
              <strong style="color:#000000">PDF</strong> &nbsp; ${test ? "Licencia de prueba" : "Contrato de cesión"}
            </td></tr>
          </table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:26px">
            <tr><td align="center" bgcolor="#000000" style="border-radius:8px">
              <a href="${escapeHtml(link.href)}" style="display:block;padding:17px 12px;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold">${pendingContract ? "Revisar mi pedido" : "Acceder a mis archivos"}</a>
            </td></tr>
          </table>
          <p style="margin:20px 0;font-size:14px;line-height:1.6;color:#414545">
            ${expiry} Después de confirmar, tendrás 30 minutos para descargar tus archivos.
          </p>
        </td></tr>
        <tr><td style="border-top:1px solid #d0d1d1;padding:22px 28px;color:#414545;font-size:14px;line-height:1.6">
          ¿El enlace venció o ya lo usaste? <a href="${escapeHtml(recovery.href)}" style="color:#000000;text-decoration:underline">Solicita uno nuevo</a>.`,
  );
  return { text, html };
}

export function brandedEmail(site: URL, heading: string, preview: string, content: string) {
  return `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${heading} | BITXMUSIC</title></head>
<body style="margin:0;background:#f5f6f6;color:#000000;font-family:Consolas,monospace">
  <div style="display:none;max-height:0;overflow:hidden">${preview}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f5f6f6">
    <tr><td align="center" style="padding:32px 14px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #d0d1d1;border-radius:4px">
        <tr><td style="padding:16px 28px;border-bottom:2px solid #BD77F7;color:#000000">
          <img src="${escapeHtml(new URL("/brand/mail.png", site).href)}" alt="BITXMUSIC" width="160" height="64" style="display:block;width:160px;height:64px">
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
