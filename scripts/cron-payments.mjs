// Hostinger starts this file directly with Node and injects the site's private environment.
import process from "node:process";
import { error as logError } from "node:console";

try {
  await import("tsx/esm");
  process.argv.splice(2, 0, "hostinger-work");
  await import("./payments.ts");
} catch (error) {
  const code = typeof error?.code === "string" ? error.code : "STARTUP_FAILED";
  logError("No se pudo iniciar el cron de pagos:", code);
  process.exitCode = 1;
}
