const entities: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function accessEmail({
  title, test, link, recovery, lifetime,
}: {
  title?: string;
  test?: boolean;
  link: URL;
  recovery: URL;
  lifetime: string;
}) {
  const heading = test ? "Tu compra de prueba está lista"
    : title ? "Tu compra está lista" : "Recupera tus pedidos";
  const files = test ? "ZIP del beat y licencia PDF de prueba" : "ZIP del beat y licencia PDF";
  const intro = title
    ? `Confirma el acceso para descargar los archivos de «${title}».`
    : "Confirma el acceso para ver tus pedidos y descargar tus archivos.";
  const expiry = `El enlace caduca en ${lifetime} y se usa una sola vez.`;
  const text = [
    "BITX MUSIC", heading, intro, files, link.href, expiry,
    "Después de confirmar, tendrás 30 minutos para descargar tus archivos.",
    "Si el enlace vence o ya lo usaste, solicita uno nuevo en " + recovery.href,
  ].join("\n\n");
  const html = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${heading} | BITX MUSIC</title></head>
<body style="margin:0;background:#101017;color:#f4f4f8;font-family:Arial,Helvetica,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden">${escapeHtml(intro)} ${expiry}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#101017">
    <tr><td align="center" style="padding:32px 14px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#191923;border:1px solid #333345;border-radius:16px">
        <tr><td style="padding:26px 28px;border-bottom:1px solid #333345;color:#f4f4f8">
          <strong style="font-size:25px;letter-spacing:-1.5px">BITX</strong>
          <span style="font-size:11px;letter-spacing:3px;color:#bbbace">MUSIC</span>
        </td></tr>
        <tr><td style="padding:30px 28px 10px">
          <h1 style="margin:0;font-size:29px;line-height:1.2;letter-spacing:-1px;color:#f4f4f8">${heading}</h1>
          <p style="margin:16px 0 24px;font-size:16px;line-height:1.6;color:#cbcbdc">${escapeHtml(intro)}</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#101017;border-radius:10px">
            <tr><td style="padding:18px 20px;color:#f4f4f8;font-size:15px;line-height:1.5">
              <strong style="color:#c6ff3d">ZIP</strong> &nbsp; Paquete del beat
            </td></tr>
            <tr><td style="padding:18px 20px;border-top:1px solid #333345;color:#f4f4f8;font-size:15px;line-height:1.5">
              <strong style="color:#c6ff3d">PDF</strong> &nbsp; Licencia${test ? " de prueba" : ""}
            </td></tr>
          </table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:26px">
            <tr><td align="center" bgcolor="#c6ff3d" style="border-radius:8px">
              <a href="${escapeHtml(link.href)}" style="display:block;padding:17px 12px;color:#0a0a0f;text-decoration:none;font-size:16px;font-weight:bold">Acceder a mis archivos</a>
            </td></tr>
          </table>
          <p style="margin:20px 0;font-size:14px;line-height:1.6;color:#cbcbdc">
            ${expiry} Después de confirmar, tendrás 30 minutos para descargar tus archivos.
          </p>
        </td></tr>
        <tr><td style="border-top:1px solid #333345;padding:22px 28px;color:#cbcbdc;font-size:14px;line-height:1.6">
          ¿El enlace venció o ya lo usaste? <a href="${escapeHtml(recovery.href)}" style="color:#c6ff3d;text-decoration:underline">Solicita uno nuevo</a>.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  return { text, html };
}
