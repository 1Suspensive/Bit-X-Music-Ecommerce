import { createHmac } from "node:crypto";
import { englishContract } from "../../data/english-contract";
import { hash, requiredEnv } from "./config";

export function buyerKey(email: string) {
  return createHmac("sha256", requiredEnv("SESSION_SECRET"))
    .update("bitx:contract:" + email)
    .digest("hex");
}

export const contractVersion = "BITXMUSIC-2026-12-31-v2";
export const contractText = `1. Partes y objeto
Juan Pablo Rendon, bajo la marca BITXMUSIC, es el cedente. El comprador identificado en el pedido es el cesionario. El beat comprende la composición instrumental y la grabación original identificadas en la ficha de compra. El cedente declara que tiene facultades para transferir los derechos indicados y que no ha otorgado derechos incompatibles con esta cesión.

2. Cesión exclusiva, territorio y duración
Con la aceptación escrita de ambas partes y el pago confirmado, Juan Pablo Rendon cede al comprador, en exclusiva, el 100 % de los derechos patrimoniales de autor sobre la composición instrumental y de los derechos conexos que le corresponden sobre la grabación original, para los usos de este contrato. La cesión rige en todo el mundo por el plazo legal de protección de cada derecho. BITXMUSIC retirará el beat de la venta y no volverá a venderlo, licenciarlo ni explotarlo comercialmente.

3. Una canción y sus versiones
El comprador puede adaptar, arreglar, editar, mezclar y transformar el beat para crear una sola canción original y sus versiones, incluidas las versiones en vivo, limpias, instrumentales y remezclas de esa misma canción. Podrá reproducirlas, distribuirlas, venderlas, interpretarlas, comunicarlas al público y ponerlas a disposición en medios físicos y digitales, sin límites de copias, escuchas o ingresos.

4. Audiovisuales y colaboradores
El comprador puede sincronizar la canción y sus versiones con videos, redes sociales, publicidad, películas y videojuegos, y autorizar esos usos a terceros. Puede encargar la producción y distribución a colaboradores, sellos y agregadores. Solo podrá entregar archivos fuente a quienes los necesiten para trabajar en la canción, bajo deber de confidencialidad y sin derecho de uso independiente.

5. Precio y regalías
El precio de la cesión es de USD 60 por beat, más los impuestos aplicables. El comprador recibe el 100 % de las regalías que correspondan a los derechos cedidos sobre la composición y la grabación, así como las de su máster final. Juan Pablo Rendon y BITXMUSIC no se reservan participación económica en la canción ni en sus versiones. Los acuerdos del comprador con terceros y las comisiones de distribución corren por su cuenta.

6. Autoría y créditos
Los autores conservan sus derechos morales. El comprador identificará a Juan Pablo Rendon como autor del instrumental en los créditos de autoría y usará «Prod. BITXMUSIC» en los créditos de producción cuando el medio lo permita. El comprador conserva los derechos sobre sus aportes originales. Si intervienen otros autores, acordará con ellos por escrito el reparto de sus aportes antes de registrar la canción.

7. Archivos y material de terceros
El comprador podrá usar el WAV, el proyecto FLP, los stems, samples y presets entregados para producir la canción. No podrá revender, regalar, publicar ni sublicenciar el beat aislado o sus archivos, ni incorporarlos a bancos de sonidos, plantillas o librerías. BITXMUSIC verificará los permisos de los materiales de terceros antes de la venta e identificará en la ficha las condiciones aplicables. La cesión no incluye derechos ajenos ni exclusividad sobre elementos de uso común.

8. Registro y Content ID
El comprador puede registrar la canción y el máster respetando la autoría y los derechos de terceros. Solo podrá activar Content ID o sistemas similares para la grabación final si acredita los derechos exclusivos que exige el servicio. No podrá registrar el beat aislado como referencia ni reclamar coincidencias por loops o samples compartidos. Ambas partes colaborarán para retirar reclamaciones erróneas.

9. Incumplimiento y reembolsos
Ante un incumplimiento grave, la parte afectada notificará por escrito los hechos y concederá 15 días calendario para subsanarlos, cuando sea posible. Si persiste, podrá resolver el contrato mediante aviso escrito. Si la compra se resuelve válidamente y se devuelve el precio íntegro, los derechos cedidos volverán al cedente y el comprador deberá retirar la canción de los canales que controle. Se preservan los derechos irrenunciables del consumidor.

10. Aceptación y registro del contrato
BITXMUSIC facilitará estas condiciones antes del pago. Ambas partes dejarán constancia escrita de su aceptación y conservarán una copia vinculada al pedido. Cooperarán en la inscripción del contrato ante la Dirección Nacional de Derecho de Autor de Colombia. Se aplicará la ley colombiana, sin perjuicio de las normas imperativas que protejan al consumidor.`;
export const contractHash = hash(contractText);
export const englishContractHash = hash(contractHash + "\n" + englishContract);

// Keep the full agreement on the order so subsequent revisions cannot change it.
export const contractPrefix = "Cesión exclusiva de derechos · ";
export const contractSnapshot = contractPrefix + contractVersion + "\n\n" + contractText;
const englishPrefix = "Exclusive assignment of rights · ";
export const englishContractSnapshot = englishPrefix + contractVersion + "\n\n" + englishContract;

export function contractLanguage(terms: string | null): "en" | "es" {
  return terms?.startsWith(englishPrefix) ? "en" : "es";
}

export function requiresAcceptance(terms: string | null) {
  if (terms?.startsWith(englishPrefix)) return !terms.includes("\n\nBuyer acceptance\n");
  return !!terms?.startsWith(contractPrefix) && !terms.includes("\n\nAceptación del comprador\n");
}

export function acceptedContract(snapshot: string, name: string, date: Date, source: "checkout" | "pedido") {
  if (contractLanguage(snapshot) === "en") {
    return snapshot + "\n\nBuyer acceptance\n" +
      `${name} · ${date.toISOString()} · ${source === "checkout" ? "BITXMUSIC checkout" : "Order with verified email"}\n` +
      "I accept the exclusive assignment of rights for one song and its versions.";
  }
  return snapshot + "\n\nAceptación del comprador\n" +
    `${name} · ${date.toISOString()} · ${source === "checkout" ? "Checkout de BITXMUSIC" : "Pedido con correo verificado"}\n` +
    "Acepto la cesión exclusiva de derechos para una canción y sus versiones.";
}
