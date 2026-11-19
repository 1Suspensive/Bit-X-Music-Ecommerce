# BITX MUSIC — Arquitectura e instrucciones iniciales para el agente

> Documento de arranque. Léelo completo antes de escribir código. Donde diga **[DECISIÓN ABIERTA]**, no asumas: pregunta al dueño del proyecto o deja la opción configurable detrás de una interfaz.

---

## 1. Contexto del negocio

**BITX MUSIC** vende beats musicales como **producto único y exclusivo**: cada beat se vende **una sola vez** a **$60 USD** y, tras la compra, **se elimina del catálogo**.

Cada compra entrega:

- Beat en **WAV** de alta calidad.
- Proyecto original de FL Studio (**.FLP**) editable.
- Archivos y sonidos usados en la producción (stems / samples / presets).
- **Licencia comercial completa** (PDF generado al momento de la compra).
- El comprador conserva el 100 % de las regalías según los términos de la licencia.

Lema: *TU BEAT, TU PROYECTO, TU CONTROL.* — Tono de marca: directo, creativo, orientado al productor/artista.

**Objetivos del sitio**

1. Que el visitante escuche los beats (preview) sin fricción.
2. Que compre en pocos pasos, con tarjeta débito/crédito.
3. Que descargue sus archivos de forma segura apenas se confirme el pago.
4. Que el sitio posicione bien en buscadores (SEO es prioridad).

---

## 2. Stack tecnológico (definido)

| Capa | Tecnología | Motivo |
|---|---|---|
| Framework web | **Astro 5+** (modo `hybrid`/`server` con adapter Node) | HTML casi sin JS, excelente SEO y rendimiento; permite endpoints de servidor para checkout, webhooks y descargas |
| Estilos | **Tailwind CSS 4** | Rapidez y consistencia |
| Interactividad | **Astro Islands** (reproductor, filtros, carrito/estado de compra) con **Preact** o JS vanilla | Mantener el JS mínimo |
| Base de datos | **MySQL** (incluido en Hostinger) | Compatible con el hosting |
| ORM / migraciones | **Drizzle ORM** (driver `mysql2`) | Tipado, migraciones simples, ligero |
| Validación | **Zod** | Entradas de formularios y webhooks |
| Pasarela de pagos | Capa de abstracción `PaymentProvider` | Ver sección 6 |
| Emails transaccionales | SMTP de Hostinger o **Resend/Brevo** | Confirmación de compra y enlace de descarga |
| Almacenamiento de archivos | Disco del servidor **fuera del directorio público** (fase 1); opción futura a almacenamiento S3-compatible (Cloudflare R2 / Backblaze B2) | Entrega protegida |
| Audio preview | MP3 con marca de voz (watermark) + **waveform precalculado** | Evitar piratería y cargar rápido |
| Lenguaje | **TypeScript** estricto | Calidad |
| Calidad | ESLint + Prettier + Vitest (lógica crítica) | Mantenibilidad |

### Hosting: Hostinger

- **[DECISIÓN ABIERTA]** Tipo de plan. Astro con endpoints de servidor necesita **Node.js en ejecución**. Opciones:
  1. **Hostinger Node.js Web App Hosting** (plan Business/Cloud con soporte Node.js) → recomendado si está disponible en el plan del dueño.
  2. **Hostinger VPS** (más control; Node + PM2/systemd + Nginx + MySQL).
  3. Hosting compartido sin Node → solo sería viable con Astro **100 % estático** + backend PHP aparte. **No recomendado** para este proyecto.
- El agente debe **verificar la documentación vigente de Hostinger** (versión de Node soportada, cómo desplegar apps Node, límites de tamaño de subida, acceso a MySQL remoto) antes de fijar el método de despliegue.
- Dominio con **HTTPS obligatorio** y redirección `www` → apex (o viceversa) consistente.

---

## 3. Arquitectura general

```
                ┌──────────────────────────────┐
 Visitante ───► │  Astro (SSR + páginas        │
                │  prerenderizadas)            │
                │  • Páginas SEO (home, géneros│
                │    beats, FAQ, blog…)        │
                │  • Islands: player, filtros  │
                └───────┬───────────┬──────────┘
                        │           │
              /api/checkout     /api/webhooks/payments
                        │           ▲
                        ▼           │
                ┌───────────────┐   │      ┌──────────────────┐
                │    MySQL      │   └──────│ Pasarela de pago │
                │ beats, orders │          └──────────────────┘
                │ downloads …   │
                └───────┬───────┘
                        │
                ┌───────▼───────────────────┐
                │ Almacenamiento privado     │
                │ /storage/private/…         │
                │  • WAV, FLP, stems (ZIP)   │
                │ Público: previews MP3,     │
                │  portadas, waveforms       │
                └────────────────────────────┘
```

### Estrategia de renderizado

- **Prerender (estático en build/ISR-like):** home, FAQ, licencia, legales, blog, "cómo funciona".
- **SSR:** catálogo y páginas de beat (el estado *disponible/vendido* debe ser actual), checkout, página de pedido/descarga, panel admin.
- Si el catálogo es pequeño, se puede prerenderizar y **reconstruir al vender/publicar** un beat (webhook interno que dispara rebuild). Empezar con SSR por simplicidad.

### Estructura de carpetas propuesta

```
bitx-music/
├─ src/
│  ├─ pages/
│  │  ├─ index.astro
│  │  ├─ beats/
│  │  │  ├─ index.astro                # catálogo completo + filtros
│  │  │  ├─ [genre]/index.astro        # catálogo por género (landing SEO)
│  │  │  └─ [genre]/[slug].astro       # detalle del beat
│  │  ├─ como-funciona.astro
│  │  ├─ licencia.astro
│  │  ├─ preguntas-frecuentes.astro
│  │  ├─ sobre-bitx.astro
│  │  ├─ contacto.astro
│  │  ├─ blog/…                        # fase 2 (SEO de contenido)
│  │  ├─ legal/{terminos,privacidad,reembolsos}.astro
│  │  ├─ pedido/[orderToken].astro     # estado del pago + descargas
│  │  ├─ recuperar-pedido.astro        # buscar compra por email
│  │  ├─ admin/…                       # protegido (ver sección 8)
│  │  └─ api/
│  │     ├─ checkout.ts                # crea orden + reserva el beat
│  │     ├─ webhooks/payments.ts       # confirmación de pago
│  │     ├─ download/[token]/[file].ts # entrega protegida
│  │     └─ sitemap/…                  # si se requiere dinámico
│  ├─ components/ (Player, BeatCard, GenreNav, SEO, Faq, …)
│  ├─ layouts/
│  ├─ lib/
│  │  ├─ db/ (schema.ts, client.ts, migrations/)
│  │  ├─ payments/ (provider.ts, bold.ts, …)
│  │  ├─ licenses/ (generador de PDF)
│  │  ├─ storage/ (acceso a archivos privados)
│  │  ├─ mail/
│  │  └─ seo/ (helpers de JSON-LD, meta)
│  └─ styles/
├─ public/ (previews/, covers/, waveforms/, og/, favicon)
├─ storage/private/ (FUERA de public; ignorado por git)
├─ scripts/ (importar beats, generar preview + waveform)
├─ drizzle/
├─ astro.config.mjs
├─ .env.example
└─ README.md
```

---

## 4. Secciones del sitio

**Propuestas por el dueño:** Home · Catálogo por géneros · Preguntas frecuentes.

**Secciones adicionales recomendadas:**

| Sección | Para qué |
|---|---|
| **Detalle de beat** (`/beats/{genero}/{slug}`) | Ficha con player, BPM, tono, mood, qué incluye, botón de compra; es la página que más posicionará |
| **Cómo funciona** | Explica el proceso de compra en 5 pasos; reduce dudas |
| **Licencia** | Texto claro de lo que se puede y no hacer; genera confianza |
| **¿Qué incluye?** (bloque reutilizable) | WAV + FLP + sonidos + licencia, visible en home y en cada beat |
| **Sobre BITX** | Marca/productor, prueba social |
| **Contacto / Soporte** | Email, redes, formulario con anti-spam |
| **Recuperar mi pedido** | Reencontrar descargas con email + código, sin necesitar cuenta |
| **Páginas legales** | Términos, privacidad, política de reembolsos (producto digital) |
| **Blog** (fase 2) | Artículos tipo "cómo mezclar un beat de trap en FL Studio" para tráfico orgánico |


**Navegación:** Home · Beats (con submenú de géneros) · Cómo funciona · Licencia · FAQ · Contacto.

**Cada tarjeta de beat:** portada, nombre, género, BPM, tono, mood, botón ▶ preview, precio $60 USD, botón "Abrir".

**Reproductor:** persistente entre páginas (usar `transition:persist` de Astro View Transitions o un island global), un solo audio a la vez, barra de progreso con waveform, accesible por teclado.

---

## 4.1 Identidad visual y diseño (definido)

**Dirección:** *minimalista y urbano, tema oscuro*. Estética de "estudio de noche": casi negro, mucho espacio vacío, tipografía fuerte, texturas sutiles y un único acento eléctrico (lima ácido) reservado para la acción de compra. Menos adornos, más contraste y jerarquía. Debe sentirse como una tienda de beats, no como un SaaS genérico.

**Principios**

1. **Una sola acción destacada por pantalla:** el lima ácido se usa únicamente en el botón de compra, el precio y el estado "Disponible". No usarlo como decoración.
2. **Mucho aire, pocos elementos:** rejillas limpias, bordes de 1px en lugar de sombras pesadas.
3. **Textura sutil, no ruido visual:** grano y degradados suaves de fondo, nunca sobre el texto en detrimento de la legibilidad.
4. **El audio es el protagonista:** la waveform y el reproductor son el elemento gráfico central.
5. **Rendimiento primero:** ninguna animación o textura puede perjudicar Core Web Vitals (ver sección 7).

**Logo:** aún no existe. Usar un **wordmark provisional** en texto (`BITX` en la fuente de títulos, peso alto, con `MUSIC` en mono y tamaño menor), implementado como componente `Logo.astro` con SVG/texto para sustituirlo en un solo lugar cuando haya logo definitivo. Favicon provisional: la "B" sobre fondo `#0A0A0F` con acento lima. **[DECISIÓN ABIERTA]** logo definitivo.

### Paleta (tokens)

| Rol | Valor | Uso |
|---|---|---|
| `bg` | `#0A0A0F` | Fondo base |
| `surface` | `#12121A` | Tarjetas y secciones |
| `elevated` | `#1B1B27` | Hover, modales, reproductor |
| `line` | `#2A2A3A` | Bordes de 1px |
| `ink` | `#F4F4F8` | Texto principal |
| `muted` | `#9A9AB0` | Texto secundario |
| `lime` | `#C6FF3D` | **Acento principal: compra, precio, "Disponible"** |
| `violet` | `#8B5CF6` | Acento secundario: brillos, hover, scrollbar |
| `magenta` | `#EC4899` | Solo en degradados puntuales con `violet` |
| `sold` | `#FF4D6D` | Estado "Vendido" |

- Texto sobre `lime`: usar `#0A0A0F` (contraste AA). Verificar contraste AA en todos los pares texto/fondo.
- Cada género puede tener un **tono propio** (por ejemplo trap violeta, reggaetón magenta, drill cian, boom bap ámbar) usado solo como brillo de borde/hover en tarjetas y como acento de su landing. Definirlos como variables `--genre-color` por género (campo `accent_color` en la tabla `genres`).

```css
/* src/styles/global.css (Tailwind 4) */
@import "tailwindcss";

@theme {
  --color-bg: #0A0A0F;
  --color-surface: #12121A;
  --color-elevated: #1B1B27;
  --color-line: #2A2A3A;
  --color-ink: #F4F4F8;
  --color-muted: #9A9AB0;
  --color-lime: #C6FF3D;
  --color-violet: #8B5CF6;
  --color-magenta: #EC4899;
  --color-sold: #FF4D6D;
  --font-display: "Space Grotesk", sans-serif;
  --font-body: "Inter", sans-serif;
  --font-mono: "JetBrains Mono", monospace;
}
```

### Tipografía

- **Títulos:** Space Grotesk (peso 600–700), grandes y con `tracking` ajustado.
- **Cuerpo:** Inter (400–500).
- **Datos técnicos (BPM, tono, precio, etiquetas):** JetBrains Mono.
- Autoalojadas con Fontsource, solo los pesos necesarios, `font-display: swap`, precarga de la fuente de títulos.

### Texturas y fondos

- **Grano:** overlay fijo con ruido SVG o PNG pequeño en mosaico, opacidad 4–6 %, `pointer-events: none`.
- **Degradados difuminados** muy tenues (violeta/magenta al 10–15 % de opacidad) detrás del hero y de secciones clave; no más de uno por pantalla.
- **Cuadrícula/línea fina** opcional de fondo en el hero, a baja opacidad.
- Bordes de 1px (`line`); en hover, borde con el color del género o `violet`.

### Animaciones (ligeras, con propósito)

| Elemento | Animación |
|---|---|
| Aparición de secciones | Fade + desplazamiento de 8–12px al entrar en viewport (`IntersectionObserver` o CSS `animation-timeline: view()`) |
| Tarjeta de beat | Hover: leve elevación, brillo de borde, la portada hace zoom suave (≤ 1.03) |
| Waveform | Se anima solo mientras el beat suena; en reposo es estática |
| Botón de compra | Transición de brillo/relleno en hover; sin rebotes |
| Franja de géneros | Marquee lento y opcional en home, se pausa en hover |
| Cambio de página | View Transitions de Astro (fade corto); el reproductor persiste |

**Reglas:** duración 150–400 ms, easing suave, animar solo `transform` y `opacity`, y **respetar siempre `prefers-reduced-motion`** (desactivar marquee y movimientos). Sin librerías de animación pesadas: CSS y JS mínimo.

### Barra de desplazamiento personalizada

Fina, oscura y con acento violeta al pasar el cursor. Incluir ambas sintaxis (estándar y WebKit):

```css
:root {
  --scroll-track: #0A0A0F;
  --scroll-thumb: #2E2E42;
  --scroll-thumb-hover: #8B5CF6;
}

/* Estándar: Firefox y Chrome moderno */
html {
  scrollbar-width: thin;
  scrollbar-color: var(--scroll-thumb) var(--scroll-track);
}

/* WebKit: Safari y Chrome anterior */
::-webkit-scrollbar { width: 12px; height: 12px; }
::-webkit-scrollbar-track { background: var(--scroll-track); }
::-webkit-scrollbar-thumb {
  background: var(--scroll-thumb);
  border-radius: 999px;
  border: 3px solid var(--scroll-track);
}
::-webkit-scrollbar-thumb:hover { background: var(--scroll-thumb-hover); }
```

- No bajar de ~10px de ancho en escritorio (usabilidad). En móvil el sistema ignora gran parte de la personalización; es esperado.
- **Opcional (mejora progresiva):** barra de progreso de lectura fija en la parte superior con degradado `violet → magenta`, hecha con CSS puro (`animation-timeline: scroll()`); si el navegador no lo soporta, simplemente no se muestra.

### Componentes clave a diseñar primero

1. **Header:** wordmark a la izquierda, navegación centrada o a la derecha, fondo translúcido con `backdrop-blur` al hacer scroll.
2. **Hero (home):** frase *TU BEAT, TU PROYECTO, TU CONTROL.* en tipografía enorme, subtítulo corto, botón lima "Explorar beats" y un mini reproductor/waveform decorativo.
3. **BeatCard:** portada cuadrada, botón ▶ superpuesto, nombre, chips de género/BPM/tono en mono, precio en lima, estado (Disponible / Vendido).
4. **Bloque "Qué incluye":** cuadrícula de 6 ítems (FLP, WAV, sonidos, licencia, regalías 100 %, libertad de edición) con iconos de línea simple (usar un set tipo Lucide; **evitar emojis** como iconos en la UI final).
5. **Reproductor fijo (glass):** portada mini, título, ▶/⏸, waveform con progreso, tiempo, volumen; oculto hasta que se reproduce algo.
6. **Pasos de compra:** los 5 pasos como línea de tiempo horizontal en escritorio y vertical en móvil.
7. **Footer:** enlaces legales, redes y wordmark.

### Accesibilidad y rendimiento del diseño

- Contraste AA mínimo, foco visible (anillo lima o violeta), navegación por teclado completa y `aria-label` en controles del reproductor.
- Tamaños de toque ≥ 44px en móvil; diseño **mobile-first**.
- Imágenes de portada en WebP/AVIF con dimensiones fijas para evitar CLS.
- Las texturas deben ser archivos ligeros (< 20 KB) o CSS/SVG inline.

---

## 5. Modelo de datos (MySQL)

```text
genres        (id, slug, name, description, seo_title, seo_description, accent_color, sort_order)
beats         (id, slug, title, genre_id, bpm, musical_key, mood, tags(json),
               description, price_usd_cents, status ENUM('draft','available','reserved','sold','archived'),
               reserved_until DATETIME NULL, cover_path, preview_path, waveform_path,
               private_package_path, created_at, published_at, sold_at)
orders        (id, public_token (uuid/nanoid, único), beat_id, buyer_email, buyer_name,
               amount_cents, currency, provider, provider_reference,
               status ENUM('pending','paid','failed','expired','refunded'),
               license_pdf_path, created_at, paid_at, ip_hash)
download_grants (id, order_id, token_hash, expires_at, max_downloads, downloads_count, created_at)
download_logs (id, grant_id, file_key, ip_hash, user_agent, created_at)
payment_events (id, provider, event_id UNIQUE, payload_json, processed_at)  -- idempotencia
faqs          (id, question, answer, sort_order)           -- opcional, o en contenido estático
admin_users   (id, email, password_hash, created_at)        -- o auth por variables de entorno en fase 1
```

Índices clave: `beats(status, genre_id)`, `beats(slug)` único, `orders(public_token)` único, `payment_events(event_id)` único.

---

## 6. Flujo de compra (crítico: beats únicos)

Como cada beat se vende **una sola vez**, hay que evitar que dos personas paguen el mismo beat.

1. El visitante pulsa **Comprar** → pide solo **nombre y email**.
2. `POST /api/checkout`:
   - En una **transacción**: verificar `beats.status = 'available'` → pasar a `'reserved'` con `reserved_until = now + 15 min` (usar `UPDATE … WHERE status='available'` y revisar filas afectadas para garantizar atomicidad).
   - Crear `orders` en `pending` y crear la sesión/enlace de pago en la pasarela.
   - Redirigir al checkout de la pasarela (preferible **checkout hospedado**: el sitio nunca toca datos de tarjeta).
3. Un **job periódico** (cron o chequeo perezoso en cada petición) libera reservas vencidas: `reserved → available`, `orders → expired`.
4. **Webhook** `POST /api/webhooks/payments`:
   - Verificar **firma** del proveedor.
   - Idempotencia con `payment_events.event_id`.
   - Si el pago es aprobado: `orders → paid`, `beats → sold` (se retira del catálogo), generar licencia PDF, crear `download_grants`, enviar email.
   - Si el pago falla/expira: liberar el beat.
   - **Nunca confiar en la redirección del navegador** para marcar un pago como exitoso; solo en el webhook (o verificación server-to-server).
5. Página `/pedido/{public_token}`: muestra estado (consulta periódica mientras está `pending`) y, si está `paid`, los botones de descarga.
6. Descargas: `/api/download/{token}/{file}` valida el token, expiración y límite de descargas, registra el log y **hace streaming** del archivo desde el almacenamiento privado (soportar `Range` y `Content-Disposition`).

### Pasarela de pagos — [DECISIÓN ABIERTA]

Precio fijado en **USD** y el dueño está en Colombia. Implementar una interfaz:

```ts
interface PaymentProvider {
  createCheckout(input: { orderId: string; amountCents: number; currency: string;
                          buyerEmail: string; returnUrl: string }): Promise<{ redirectUrl: string; providerRef: string }>;
  verifyWebhook(req: Request): Promise<{ eventId: string; providerRef: string;
                                          status: 'paid' | 'failed' | 'expired' }>;
}
```

Candidatas (el agente debe **confirmar con la documentación actual** soporte de USD, tarjetas internacionales, comisiones y disponibilidad para comercios en Colombia):

- **Bold** (Colombia) — probable si se cobra/convierte en COP.
- **Wompi / ePayco / PayU** — alternativas colombianas.
- **PayPal** — cobertura internacional.
- **Merchant of record** (Lemon Squeezy, Paddle, etc.) — si se quiere delegar impuestos/IVA internacional; confirmar elegibilidad en Colombia.

Si la pasarela cobra en COP, definir con el dueño la **tasa de conversión** y mostrarla con claridad al comprador. Implementar primero **un** proveedor, con el resto detrás de la interfaz.

---

## 7. SEO (prioridad alta)

**Técnico**

- URLs limpias y estables: `/beats/trap/nombre-del-beat`.
- `<title>` y `<meta description>` únicos por página; plantillas con BPM + género + palabra clave ("Beat de trap 140 BPM — comprar con proyecto FL Studio").
- **Canonical** en todas las páginas; Open Graph y Twitter Cards (imagen 1200×630 por beat).
- **sitemap.xml** (`@astrojs/sitemap` o endpoint dinámico) + **robots.txt**; excluir `/admin`, `/pedido`, `/api`.
- **Datos estructurados JSON-LD:**
  - `Organization` y `WebSite` en home.
  - `Product` + `Offer` (precio, moneda, `availability`: `InStock` / `SoldOut`) y `MusicRecording`/`AudioObject` (preview) en cada beat.
  - `FAQPage` en preguntas frecuentes.
  - `BreadcrumbList` en catálogo/género/beat.
- Rendimiento: Core Web Vitals en verde. Imágenes con `astro:assets` (WebP/AVIF, `width/height`, `loading="lazy"`), fuentes autoalojadas con `font-display: swap`, JS mínimo, **no precargar audio** (`preload="none"` hasta que el usuario pulse ▶).
- HTML semántico, un solo `<h1>` por página, jerarquía de encabezados, `alt` descriptivo.
- Compresión Brotli/gzip y caché de estáticos con cabeceras `Cache-Control` adecuadas.
- Idioma `es` (definir si se agrega `en` más adelante con `hreflang`).

**Contenido**

- Cada **página de género** es una landing con texto introductorio propio (150–300 palabras), no solo una lista de beats.
- **Beats vendidos:** mantener la URL con estado "Vendido" un tiempo, mostrar beats similares disponibles y marcar `availability: SoldOut`; no devolver 404 inmediato. **[DECISIÓN ABIERTA]**: política posterior (301 al género o `410`).
- Enlazado interno: beats relacionados, migas de pan, enlaces del home a los géneros.
- Blog (fase 2) para palabras clave informacionales.

**Medición:** Google Search Console + analítica respetuosa con la privacidad (Plausible/Umami o GA4 con consentimiento). Eventos: reproducción de preview, clic en comprar, compra completada.

---

## 8. Seguridad y protección de contenido

- **Nunca** exponer el WAV/FLP/stems en `public/`. Solo salen vía endpoint con token.
- Tokens de descarga aleatorios y largos; guardar **solo el hash**; expiración (p. ej. 7–30 días) y límite de descargas (p. ej. 5–10), con opción de reenvío desde "Recuperar pedido".
- Previews: **MP3 128 kbps**, recortado (30–60 s) y con **voz marca** (tag) cada pocos segundos. El script `scripts/make-preview.ts` (ffmpeg) debe generar el preview, el waveform (JSON de picos) y la miniatura desde el WAV original.
- Verificar firma de webhooks, usar `timingSafeEqual`, idempotencia, rate limiting en `/api/checkout` y `/recuperar-pedido`.
- Cabeceras de seguridad: CSP, `X-Content-Type-Options`, `Referrer-Policy`, HSTS.
- Admin: autenticación con contraseña hasheada (argon2/bcrypt) + sesión con cookie `HttpOnly`/`Secure`/`SameSite`; idealmente 2FA en fase 2. Ruta no indexada.
- Sanitizar todo input, consultas parametrizadas (Drizzle lo hace), validación con Zod.
- Datos personales mínimos (nombre, email); IP solo hasheada. Cumplir la política de privacidad.
- Backups periódicos de MySQL **y** de `storage/private`.

---

## 9. Panel de administración (fase 1 mínima)

- Login.
- Crear/editar beat: título, género, BPM, tono, mood, tags, descripción, portada, subir `package.zip` (WAV + FLP + sonidos) y WAV master; el sistema genera preview/waveform.
- Cambiar estado (borrador/disponible/archivado), ver órdenes, reenviar email de descarga, marcar reembolso.
- Alternativa para arrancar rápido: **script CLI** `npm run beat:add -- --wav … --package …` y gestión de órdenes por consola/SQL, dejando el panel web para fase 2.

---

## 10. Contenido legal y de negocio (ojo)

- La **licencia** debe redactarla/revisarla alguien con criterio legal. Debe definir: uso comercial permitido, plataformas, registro en sociedades de gestión/ContentID, qué se puede modificar, si se transfiere propiedad o solo licencia exclusiva, restricciones (reventa del beat tal cual, registro como "beat" en librerías, etc.).
- **Riesgo clave:** los "sonidos y archivos usados en la producción" (samples, presets, plugins) deben ser **libres de derechos o con licencia que permita sublicenciar** en venta exclusiva. El agente no resuelve esto; debe quedar como **checklist del productor** al subir cada beat (campo `samples_cleared` en el admin).
- Política de reembolsos para producto digital (normalmente no reembolsable tras la descarga; dejarlo explícito antes del pago).
- Términos, privacidad y consentimiento de cookies si se usan analíticas.

---

## 11. Preguntas frecuentes iniciales (contenido semilla)

1. ¿Qué incluye la compra?
2. ¿Si compro un beat, lo vuelven a vender? (No: se retira del catálogo.)
3. ¿Puedo publicar en Spotify, Apple Music, YouTube y TikTok?
4. ¿Me quedo con el 100 % de las regalías?
5. ¿Puedo modificar el beat y la estructura?
6. ¿Necesito FL Studio? ¿Qué versión?
7. ¿Cómo descargo los archivos y por cuánto tiempo?
8. ¿Qué medios de pago aceptan?
9. ¿Puedo pedir un beat personalizado o una mezcla/master?
10. ¿Qué pasa si tengo un problema con la descarga o el pago?

---

## 12. Plan de trabajo por fases (instrucciones para el agente)

**Regla general:** trabaja por fases; al final de cada una entrega algo que corra (`npm run dev`) y un resumen de lo hecho + qué sigue. No avances de fase sin dejar la anterior funcionando.

### Fase 0 — Preparación
- Inicializar proyecto Astro + TypeScript estricto + Tailwind + ESLint/Prettier.
- Configurar adapter Node, variables de entorno y `.env.example`.
- Verificar documentación vigente de Hostinger (Node, MySQL, despliegue) y proponer el método de deploy.

### Fase 1 — Base visual y contenido estático
- Layout, header/footer y sistema de diseño siguiendo **estrictamente la sección 4.1** (tokens de color, tipografías autoalojadas, grano, scrollbar personalizada, animaciones ligeras con `prefers-reduced-motion`, wordmark provisional `Logo.astro`).
- Construir primero los componentes base: Header, Hero, BeatCard (con datos de ejemplo), bloque "Qué incluye", Footer.
- Home, Cómo funciona, Licencia (placeholder de texto), FAQ (con JSON-LD `FAQPage`), Contacto, legales (placeholders).
- Componente `SEO.astro` (title, description, canonical, OG, JSON-LD).

### Fase 2 — Catálogo y reproductor
- Esquema de BD + migraciones + seed con 6–10 beats de prueba.
- Catálogo `/beats`, páginas de género y detalle de beat.
- Filtros (género, BPM, tono, mood) y orden.
- Reproductor con waveform, un solo audio activo, persistente entre páginas, accesible.
- Script de generación de preview + waveform.

### Fase 3 — Compra y entrega
- Interfaz `PaymentProvider` + primer proveedor (en modo sandbox).
- Checkout con reserva atómica de beat, webhook idempotente, expiración de reservas.
- Generación de PDF de licencia, email de confirmación, página `/pedido/{token}`, descargas protegidas, "Recuperar pedido".
- Tests (Vitest) de: reserva concurrente, idempotencia del webhook, expiración y validación de tokens.

### Fase 4 — Admin y SEO final
- Panel (o CLI) para gestionar beats y órdenes.
- Sitemap, robots, JSON-LD completo, OG por beat, auditoría Lighthouse (objetivo ≥ 90 en todas las categorías).
- Configurar Search Console y analítica.

### Fase 5 — Despliegue y operación
- Deploy en Hostinger, HTTPS, redirecciones, variables de entorno de producción.
- Pasar a credenciales **productivas** de la pasarela y hacer una compra real de prueba.
- Backups automáticos, monitoreo básico y documentación (`README.md` con runbook).

### Fase 6 (opcional) — Crecimiento
- Blog, versión en inglés (`hreflang`), listas de espera/notificaciones de nuevos beats, cupones, bundles.

---

## 13. Criterios de aceptación globales

- [ ] Un beat no puede venderse dos veces, ni con compras simultáneas.
- [ ] El comprador recibe sus archivos solo tras pago confirmado por webhook verificado.
- [ ] Ningún archivo maestro es accesible por URL pública.
- [ ] Preview funcional sin precargar audio; un solo reproductor activo a la vez.
- [ ] Lighthouse ≥ 90 (Performance, SEO, Accessibility, Best Practices) en home, género y beat.
- [ ] JSON-LD válido (Rich Results Test) en home, FAQ y beat.
- [ ] Sitio responsive (móvil primero) y usable con teclado.
- [ ] Todo el contenido en español.
- [ ] `README.md` con instalación, variables de entorno, despliegue y runbook.

---

## 14. Variables de entorno (`.env.example`)

```env
SITE_URL=https://tu-dominio.com
DATABASE_URL=mysql://user:pass@host:3306/bitx
PAYMENT_PROVIDER=bold
PAYMENT_API_KEY=
PAYMENT_WEBHOOK_SECRET=
MAIL_FROM="BITX MUSIC <hola@tu-dominio.com>"
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=
PRIVATE_STORAGE_DIR=./storage/private
DOWNLOAD_TOKEN_TTL_DAYS=14
DOWNLOAD_MAX_PER_GRANT=10
RESERVATION_MINUTES=15
ADMIN_EMAIL=
ADMIN_PASSWORD_HASH=
SESSION_SECRET=
```

---

## 15. Decisiones abiertas (resolver con el dueño)

1. Tipo de plan de Hostinger (Node.js Web App vs VPS) y límites de almacenamiento.
2. Pasarela de pagos definitiva, moneda de cobro (USD vs COP) y manejo de impuestos.
3. Texto legal de la licencia (exclusiva, transferencia de derechos, restricciones).
4. Política de URLs de beats vendidos a largo plazo.
5. Almacenamiento de archivos: disco del servidor ahora vs. R2/B2 más adelante.
6. ¿Panel admin web desde el inicio o CLI en fase 1?
7. Logo definitivo (hay wordmark provisional) y tag de voz para los previews. La paleta, tipografía y estilo ya están definidos en la sección 4.1.
8. Idiomas: ¿solo español o también inglés (mercado de productores internacionales)?

---

## 16. Primer mensaje sugerido para el agente

> Lee `BITX-MUSIC-arquitectura.md`. Empieza por la **Fase 0 y Fase 1**: inicializa el proyecto Astro + Tailwind + TypeScript, configura el adapter Node y construye el layout, el sistema de diseño (sección 4.1: tema oscuro minimalista y urbano, acento lima, grano sutil, scrollbar personalizada, animaciones ligeras) y las páginas estáticas (Home, Cómo funciona, Licencia, FAQ, Contacto). Antes de codificar, confirma conmigo las **decisiones abiertas** que bloqueen la fase (hosting y pasarela pueden esperar a la Fase 3). Entrégame al final un resumen corto y cómo ejecutar el proyecto.
