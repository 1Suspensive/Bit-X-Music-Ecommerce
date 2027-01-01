import { createHash } from "node:crypto";

export const motionInitScript =
  'if ("IntersectionObserver" in window) document.documentElement.classList.add("motion-ready");';

export const themeInitScript = `try {
  if (localStorage.getItem("bitx-theme") === "light")
    document.documentElement.dataset.theme = "light";
} catch {}`;

const themeScriptHash = createHash("sha256")
  .update(themeInitScript)
  .digest("base64");

const motionScriptHash = createHash("sha256")
  .update(motionInitScript)
  .digest("base64");

export function securityHeaders(development = false) {
  const policy = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self' mailto: https://gumroad.com https://*.gumroad.com",
    `script-src 'self' 'sha256-${motionScriptHash}' 'sha256-${themeScriptHash}'`,
    "script-src-attr 'none'",
    development ? "style-src 'self' 'unsafe-inline'" : "style-src 'self'",
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    ...(development ? [] : ["upgrade-insecure-requests"]),
    development ? "connect-src 'self' ws: wss:" : "connect-src 'self'",
  ].join("; ");

  return {
    "Content-Security-Policy": policy,
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    ...(development ? {} : { "Strict-Transport-Security": "max-age=31536000" }),
  };
}
