import process from "node:process";
import { hashPassword } from "../src/lib/auth/password";

const password = process.argv[2];

if (!password || password.length < 8) {
  console.error(
    "Uso: npm run admin:hash -- <contraseña-de-8-o-más-caracteres>",
  );
  process.exit(1);
}

hashPassword(password)
  .then((hash) => {
    console.log("\nCopia esta línea en tu .env o en las variables del servidor:\n");
    console.log(`ADMIN_PASSWORD_HASH=${hash}\n`);
  })
  .catch((error) => {
    console.error("No se pudo generar el hash:", error);
    process.exit(1);
  });
