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
| Interactividad | **Astro Islands** (reproductor, filtros, estado de compra) con **Preact** o JS vanilla | Mantener el JS mínimo |
| Base de datos | **MySQL** (incluido en Hostinger) | Compatible con el hosting |
| ORM / migraciones | **Drizzle ORM** (driver `mysql2`) | Tipado, migraciones simples, ligero |
| Validación | **Zod** | Entradas de formularios y webhooks |
| Pasarela de pagos | **Gumroad** detrás de `PaymentProvider` | Checkout alojado, webhooks y conciliación por API (sección 6) |
| Emails transaccionales | **Resend Free** por API HTTPS, con **SMTP de Hostinger** como alternativa configurable | Confirmación de compra, entrega y recuperación (sección 6.3) |
| Almacenamiento de archivos | Disco del servidor **fuera del directorio público** (fase 1); opción futura a almacenamiento S3-compatible (Cloudflare R2 / Backblaze B2) | Entrega protegida |
| Audio preview | MP3 con marca de voz (watermark) + **waveform precalculado** | Evitar piratería y cargar rápido |
| Lenguaje | **TypeScript** estricto | Calidad |
| Calidad | ESLint + Prettier + Vitest (lógica crítica) | Mantenibilidad |

### Hosting: Hostinger

- **[DECISIÓN ABIERTA]** Tipo de plan. Astro con endpoints de servidor necesita **Node.js en ejecución**. Opciones:
  1. **Hostinger Node.js Web App Hosting** (Business/Unlimited o Cloud) admite Astro con backend. Confirmar en hPanel el plan contratado y probar el despliegue. [Guía de aplicaciones Node.js de Hostinger](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)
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
              /api/checkout     /api/webhooks/payments/{key}
                        │           ▲
                        ▼           │
                ┌───────────────┐   │      ┌──────────────────┐
                │    MySQL      │   └──────│     Gumroad      │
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
│  │  ├─ recuperar-pedido.astro        # recuperar compras con verificación por email
│  │  ├─ admin/…                       # protegido (ver sección 8)
│  │  └─ api/
│  │     ├─ checkout.ts                # abre el checkout de Gumroad
│  │     ├─ webhooks/payments/[key].ts # recibe notificaciones de Gumroad
│  │     ├─ download/[token]/[file].ts # entrega protegida
│  │     └─ sitemap/…                  # si se requiere dinámico
│  ├─ components/ (Player, BeatCard, GenreNav, SEO, Faq, …)
│  ├─ layouts/
│  ├─ lib/
│  │  ├─ db/ (schema.ts, client.ts, migrations/)
│  │  ├─ payments/ (provider.ts, gumroad.ts)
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
| **Recuperar mi pedido** (`/recuperar-pedido`) | Recuperar descargas de compras vigentes con un enlace enviado al correo del pago, incluso con el beat retirado del catálogo |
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
7. **Footer:** enlaces legales, «Recuperar mi pedido», redes y wordmark.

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
               description, price_usd_cents, status ENUM('draft','available','sold','archived'),
               gumroad_product_id, gumroad_checkout_url, sold_order_id,
               cover_path, preview_path, waveform_path, private_package_path,
               created_at, published_at, sold_at)
orders        (id, public_token (identificador opaco), beat_id, buyer_email_normalized, buyer_name,
               amount_cents, currency, provider, provider_reference, provider_synced_at,
               status ENUM('paid','refunded','disputed','review'),
               private_package_path, license_pdf_path, license_version, created_at, paid_at)
recovery_tokens (id, buyer_email_normalized, token_hash, expires_at, used_at, created_at)
download_grants (id, order_id, token_hash, expires_at, revoked_at, max_downloads, downloads_count, created_at)
download_logs (id, grant_id, file_key, ip_hash, user_agent, created_at)
payment_events (id, provider, sale_id, event_kind, received_at, processed_at, attempts, last_error)
order_jobs    (id, order_id, kind, status, attempts, next_attempt_at)  -- entrega y notificación
faqs          (id, question, answer, sort_order)           -- opcional, o en contenido estático
admin_users   (id, email, password_hash, created_at)        -- o auth por variables de entorno en fase 3
```

Índices clave en `beats(status, genre_id)` y `orders(buyer_email_normalized, status)`. Unicidad para `beats(slug)`, `beats(gumroad_product_id)`, `beats(sold_order_id)`, `orders(public_token)`, `orders(provider, provider_reference)` y `order_jobs(order_id, kind)`. La asignación de `sold_order_id` es atómica e irreversible desde el flujo de pago. Adaptar el esquema existente con una migración que conserve pedidos y descargas. Revisar cualquier reserva previa antes de retirar sus campos.

---

## 6. Flujo de compra (crítico: beats únicos)

### 6.1 Checkout e inventario en Gumroad

1. BITX MUSIC conserva el catálogo, los previews, el resumen de compra, la licencia y las descargas. En la ficha se muestra el precio base de **$60 USD**, qué se entrega y que el pago se completa en Gumroad. `POST /api/checkout` valida que el beat siga disponible y abre su URL de Gumroad con `wanted=true`. El cobro y la captura de datos de tarjeta ocurren en Gumroad. Gumroad puede aplicar impuestos o mostrar el cargo en moneda local donde esté habilitado. [Checkout en sitios externos](https://gumroad.com/help/article/44-build-gumroad-into-your-website) · [Parámetros de checkout](https://gumroad.com/help/article/270-url-parameters) · [Monedas](https://gumroad.com/help/article/46-what-currency-does-gumroad-use)
2. Crear **un producto digital de pago único por beat**, con precio fijo y tope total de **una unidad** en Gumroad (`max_purchase_count=1`). Deshabilitar Discover, precio variable, descuentos (incluida la paridad de poder adquisitivo) y selección de cantidad para estos productos. Validar que el precio, la unidad disponible y la asociación `product_id` coincidan antes de publicar el beat en BITX. Gumroad controla el inventario del checkout, incluido el acceso directo por URL. Una reserva local con temporizador dejaría activos los enlaces ya abiertos. Tras confirmar la venta, despublicar también el producto en Gumroad y reintentar si falla. [Control de inventario en Gumroad](https://github.com/antiwork/gumroad/blob/main/app/models/link.rb) · [Discover](https://gumroad.com/help/article/79-gumroad-discover) · [Descuentos por país](https://gumroad.com/help/article/327-purchasing-power-parity) · [Despublicación](https://gumroad.com/help/article/248-delete-a-product)
3. Configurar el contenido de Gumroad con instrucciones y un enlace fijo a `/recuperar-pedido`. Gumroad envía su recibo y BITX envía el correo con acceso al pedido. La entrega funciona aunque el comprador cierre Gumroad. El retorno al sitio solo muestra instrucciones o solicita verificación por correo. El ZIP y el PDF se sirven desde BITX. [Recibos de Gumroad](https://gumroad.com/help/article/282-how-do-purchases-work-for-my-customers) · [Contenido del producto](https://gumroad.com/help/article/149-adding-a-product)
4. La compra y el acceso se asocian al correo del comprador. Desactivar la opción de regalo en la configuración de checkout de la cuenta vendedora de Gumroad. Verificar el checkout desde BITX y por el enlace directo del producto. [Configuración de regalos en el código de Gumroad](https://github.com/antiwork/gumroad/blob/main/app/models/link.rb)
5. Validar con un producto de prueba que Gumroad permite publicar y entregar mediante el enlace seguro a BITX. Gumroad ha ofrecido entrega personalizada por URL y sus reglas actuales exigen que el cliente pueda recibir lo que compró. Si el formato previsto no está disponible en la cuenta, confirmar con Gumroad qué modalidad de entrega admite antes de publicar beats. [Entrega personalizada](https://gumroad.gumroad.com/p/custom-delivery-for-all) · [Reglas de entrega](https://gumroad.com/help/article/155-things-you-cant-sell-on-gumroad)

### 6.2 Notificaciones, verificación y entrega

- `PaymentProvider` encapsula la construcción del enlace, la lectura de notificaciones y la consulta de ventas. Registrar `sale`, `refund`, `dispute` y `dispute_won` con `PUT /v2/resource_subscriptions`. Usar URLs HTTPS con una clave aleatoria por entorno y evitar registrarla en logs. Validar con Zod el tipo de contenido y los campos mínimos observados en las notificaciones, incluido el identificador de venta. La clave de la URL filtra solicitudes. La comprobación del pago se hace por separado con la API autenticada. [API de Gumroad](https://gumroad.com/api) · [Suscripciones admitidas](https://github.com/antiwork/gumroad/blob/main/app/models/resource_subscription.rb) · [Rutas de la API](https://github.com/antiwork/gumroad/blob/main/config/routes.rb)
- Persistir cada aviso válido antes de responder `2xx`. Procesarlo con `GET /v2/sales/{sale_id}` usando un token de servidor con acceso a ventas de la cuenta. Verificar la venta, vendedor, `product_id`, cantidad, precio base de 6000 centavos en USD y correo devuelto por Gumroad. Confirmar que el ID aparece en los resultados de ventas exitosas de `GET /v2/sales` cuando la consulta individual carezca de estado explícito. Un `success: true` de la API indica que la consulta funcionó y el campo `paid` por sí solo indica que el precio es distinto de cero. Obtener el nombre para la licencia desde Gumroad si está disponible. Si falta, pedirlo en BITX tras verificar el correo y antes de emitir el PDF. [API de ventas de Gumroad](https://github.com/antiwork/gumroad/blob/main/app/controllers/api/v2/sales_controller.rb) · [Campos y filtros de venta](https://github.com/antiwork/gumroad/blob/main/app/models/purchase.rb)
- Confirmar la orden y asignar el beat al pedido en una sola transacción. La referencia externa única impide duplicar una venta. La asignación atómica de `sold_order_id` impide emitir dos licencias para el mismo beat. Un segundo cobro verificado se registra en estado `review`, genera una alerta y se gestiona en Gumroad sin habilitar la entrega. El catálogo muestra solo beats disponibles y conserva la ficha «Vendido» según la sección 7.
- Si un cobro verificado llega marcado como regalo, enviar la operación a `review` y gestionarla en Gumroad sin emitir licencia, habilitar descargas ni enviar accesos al destinatario. Suspender la oferta del beat en BITX y Gumroad mientras se resuelve el incidente. Distinguir el registro del cobro del registro del destinatario para revisar la operación una sola vez.
- En esa transacción registrar tareas persistentes para generar el PDF, preparar el acceso, enviar el correo y despublicar con `PUT /v2/products/{product_id}/disable` (`edit_products`). Ejecutar con reintentos por cron. Conciliar ventas nuevas con ventanas solapadas y paginación. Revisar periódicamente por ID las compras registradas para detectar también reembolsos o disputas de ventas antiguas. Procesar cambios de una misma venta en serie a partir del estado vigente del proveedor. El correo fallido deja el pedido pagado y visible para el comprador cuando verifique su correo. [Rutas de Gumroad](https://github.com/antiwork/gumroad/blob/main/config/routes.rb) · [Cron para Node.js en Hostinger](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/)
- Un reembolso total revoca los accesos y una disputa abierta los suspende. Restaurar el acceso tras una resolución favorable solo si Gumroad confirma que la compra sigue vigente. Enviar reembolsos parciales o estados ambiguos a revisión. Despublicar el producto antes de iniciar un reembolso manual y mantenerlo retirado tras cualquier reembolso o disputa. Las notificaciones atrasadas deben conservar el estado vigente. [Contracargos en Gumroad](https://gumroad.com/help/article/134-how-does-gumroad-handle-chargebacks)

### 6.3 Correos de BITX MUSIC

- **Resend Free** es el proveedor de salida inicial. Ofrece **3.000 correos al mes y 100 al día**, con API HTTPS e idempotencia. Verificar el dominio remitente y mantener un solo proveedor activo para que cada reintento salga por un canal. [Precios de Resend](https://resend.com/pricing) · [Idempotencia de Resend](https://resend.com/docs/dashboard/emails/idempotency-keys)
- **SMTP de Hostinger** queda disponible como alternativa si hay un buzón activo. Hostinger Unlimited ofrece correo profesional con **100 envíos en 24 horas por buzón de prueba**. La guía indica **un año con facturación anual o superior**, o **un mes con facturación mensual**. Si se activa esta alternativa, confirmar cuota y vigencia en hPanel y usar `smtp.hostinger.com:465` con TLS. [Correo incluido en Unlimited](https://www.hostinger.com/support/10717644-new-web-and-cloud-hosting-limits-at-hostinger/) · [Límites de correo](https://www.hostinger.com/support/4625828-parameters-and-limits-of-hostinger-email/) · [Configuración SMTP](https://www.hostinger.com/support/1575756-how-to-get-email-account-configuration-details-for-hostinger-email/)
- Enviar en español el acceso a la compra y los enlaces de recuperación desde un dominio autenticado con SPF, DKIM y DMARC. Usar enlaces a BITX y omitir adjuntos con los archivos maestros. Registrar intentos, errores y reenvíos sin exponer tokens. Verificar recepción en buzones externos y dejar documentado el cambio de proveedor. [Autenticación de correo en Hostinger](https://www.hostinger.com/tutorials/?p=113831) · [Dominios verificados en Resend](https://resend.com/docs/dashboard/domains/introduction)

### 6.4 Recuperación por correo de beats retirados

1. El comprador introduce el correo usado en Gumroad en `/recuperar-pedido`. La respuesta es genérica para cualquier dirección. Si hay compras vigentes, enviar un enlace de un solo uso con expiración corta. Guardar su hash y aplicar límites por correo e IP. Consumirlo mediante una acción explícita para evitar que un escáner de correo lo use al abrir el enlace.
2. Tras verificar el enlace, iniciar una sesión temporal y mostrar únicamente los pedidos vigentes de ese correo. `/pedido/{public_token}` comprueba la sesión y su relación con la orden. El identificador del pedido sirve para localizarlo. Si caducó el acceso de descarga, emitir uno nuevo después de la verificación.
3. Consultar el historial de pedidos, incluidas las compras de beats vendidos o archivados. Conservar el ZIP exacto que compró la persona y su licencia en almacenamiento privado, con referencias estables en el pedido y respaldos. Archivar o retirar el beat del catálogo conserva esos archivos y el historial.
4. `/api/download/{token}/{file}` valida la vigencia del pedido, el hash, la expiración, la revocación y el límite del permiso. Restringe el archivo a los asociados al pedido y transmite desde almacenamiento privado con `Content-Disposition` y soporte de `Range`. Un permiso revocado o un pedido suspendido impiden iniciar nuevas descargas.

---

## 7. SEO (prioridad alta)

**Técnico**

- URLs limpias y estables: `/beats/trap/nombre-del-beat`.
- `<title>` y `<meta description>` únicos por página; plantillas con BPM + género + palabra clave ("Beat de trap 140 BPM — comprar con proyecto FL Studio").
- **Canonical** en todas las páginas; Open Graph y Twitter Cards (imagen 1200×630 por beat).
- **sitemap.xml** (`@astrojs/sitemap` o endpoint dinámico) + **robots.txt**. Excluir `/admin`, `/pedido`, `/recuperar-pedido` y `/api` del sitemap. Aplicar `noindex` a las páginas de pedidos y recuperación.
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
- Comparar en tiempo constante la clave de la URL del webhook y validar la venta por la API autenticada de Gumroad. Aplicar idempotencia y limitar peticiones en `/api/checkout` y `/recuperar-pedido`.
- Evitar caché y envío de referencias (`Referrer-Policy: no-referrer`) en pedidos, recuperación y descargas. Excluir sus tokens y URLs de logs y herramientas de analítica.
- Cabeceras de seguridad: CSP, `X-Content-Type-Options`, `Referrer-Policy`, HSTS.
- Admin: autenticación con contraseña hasheada (argon2/bcrypt) y sesión con cookie `HttpOnly`/`Secure`/`SameSite`. Ruta no indexada. Evaluar 2FA como mejora posterior al panel mínimo.
- Sanitizar todo input, consultas parametrizadas (Drizzle lo hace), validación con Zod.
- Datos personales mínimos (nombre, email); IP solo hasheada. Cumplir la política de privacidad.
- Backups periódicos de MySQL **y** de `storage/private`.

---

## 9. Administración del catálogo y de pedidos

- Login para el panel web en la fase 3.
- Crear/editar beat: título, género, BPM, tono, mood, tags, descripción, portada, subir `package.zip` (WAV + FLP + sonidos) y WAV master; el sistema genera preview/waveform.
- En la fase 3, cambiar el estado del catálogo (borrador, disponible o archivado). Si se elige CLI, usar un script como `npm run beat:add -- --wav … --package …` para dar de alta beats.
- En la fase 4, asociar el producto de Gumroad, consultar órdenes y reenviar el acceso desde el panel o la CLI. Al archivar, despublicar en Gumroad para cerrar también el enlace directo. Tramitar reembolsos en Gumroad y sincronizar su estado en BITX.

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

### Fase 3 — Administración del catálogo y SEO

- Implementar la gestión del catálogo desde el panel o la CLI de la sección 9. Adelantar este trabajo mientras se prepara la cuenta de Gumroad.
- Completar el SEO de las páginas públicas y auditar con Lighthouse la compilación de producción. La gestión de pedidos se incorpora en la fase 4. Verificar Search Console y la analítica en el dominio público durante la fase 5.

**Criterios de aceptación de la fase**

- [ ] Se puede crear un beat en borrador, editar sus datos, publicarlo y archivarlo. Los cambios persisten en MySQL y se reflejan en el catálogo público.
- [ ] El catálogo público muestra los beats disponibles. Los borradores y archivados quedan fuera del listado y del sitemap. Una ficha vendida que siga siendo pública indica su estado y carece de una acción de compra activa.
- [ ] Las operaciones de administración requieren acceso autorizado. Si se implementa un panel web, una sesión sin autenticar tampoco puede modificar datos enviando peticiones directamente a sus rutas.
- [ ] Las páginas públicas tienen título, descripción, canonical y metadatos Open Graph acordes con su contenido. El `sitemap.xml`, `robots.txt` y los datos estructurados se validan en la compilación de producción.
- [ ] Se ejecuta Lighthouse en móvil sobre inicio, una página de género y una ficha de beat. Cada página alcanza al menos 90 en rendimiento, accesibilidad, buenas prácticas y SEO.
- [ ] `npm run check`, `npm run lint` y `npm run build` pasan con las credenciales de Gumroad y Resend vacías.

### Fase 4 — Gumroad, entrega y recuperación de compras

- Migrar el esquema e integrar `PaymentProvider` con un producto digital por beat. Implementar el paso desde la ficha de BITX al checkout alojado de Gumroad y la vuelta mediante el correo y el enlace de recuperación. Actualizar «Cómo funciona» y las preguntas frecuentes para explicar el cobro, la entrega y la recuperación.
- Registrar las suscripciones de Gumroad, verificar las ventas por API y programar el cron de conciliación, despublicación y entrega. Aislar datos, URLs y productos de prueba de los definitivos. Usar la función oficial **Test purchase** para probar el checkout. Si el evento de prueba es sintético o la venta de prueba no aparece en la API, probar el procesamiento con fixtures en ese entorno y validar el contrato de producción por separado. [Compra de prueba de Gumroad](https://gumroad.com/help/article/62-testing-a-purchase) · [Eventos de prueba de suscripciones](https://github.com/antiwork/gumroad/blob/main/app/controllers/api/v2/resource_subscriptions_controller.rb)
- Generar la licencia PDF y habilitar el ZIP protegido en `/pedido/{token}`. Configurar **Resend Free** y verificar el dominio remitente. Documentar **SMTP de Hostinger** como alternativa. Implementar los correos y `/recuperar-pedido` según las secciones 6.3 y 6.4.
- Incorporar la consulta de pedidos y el reenvío de acceso al panel o la CLI.
- Automatizar en Vitest los casos de notificaciones repetidas y fuera de orden, verificación de ventas, transacciones concurrentes y caducidad, revocación y consumo de tokens. Usar una prueba de integración con MySQL para comprobar que solo un pedido recibe la licencia del beat.

**Criterios de aceptación de la fase**

- [ ] La ficha y el resumen se muestran en BITX. El botón abre el checkout de Gumroad para el producto correcto a $60 USD de precio base. El recibo de Gumroad incluye cómo volver a BITX.
- [ ] El checkout directo de Gumroad y el iniciado en BITX tienen los regalos desactivados. Un aviso de regalo de prueba deriva el caso a revisión y deja la licencia y las descargas sin emitir.
- [ ] El producto de prueba se puede publicar y su recibo enlaza a la entrega segura de BITX en una modalidad admitida por Gumroad.
- [ ] Dos compradores que intentan pagar a la vez por el mismo producto, incluso usando el enlace directo, producen como máximo un cobro y una licencia. Verificar la concurrencia en Gumroad con un producto de prueba y un método de prueba que reproduzca el inventario de producción. Si el método de prueba no lo reproduce, obtener confirmación de Gumroad y una validación admitida antes de activar el catálogo. Ejercitar también cantidad mayor a uno, abandono del checkout y enlace antiguo tras la venta.
- [ ] Un aviso duplicado, fabricado, de otro producto, de prueba en producción o una visita desde el navegador jamás habilita por sí sola una entrega. Una venta válida con webhook perdido se recupera por conciliación y retira el beat del catálogo. Generar una sola licencia y una sola tarea de confirmación por compra.
- [ ] Una caída de correo o de la API permite reintentar desde la cola. Simular un reembolso y una disputa, con avisos fuera de orden, y comprobar que los permisos se revocan o suspenden y el beat queda retirado en ambas tiendas.
- [ ] La administración permite consultar pedidos y reenviar el acceso. Un error de envío se puede reintentar y conserva el pago confirmado y la licencia original.
- [ ] El comprador recupera todos sus pedidos vigentes con el correo de Gumroad, desde otro dispositivo y con el enlace de descarga original vencido. También descarga el mismo ZIP y PDF aunque el beat esté vendido o archivado. Un correo ajeno, un enlace usado o vencido y un pedido sin derecho vigente impiden el acceso.
- [ ] La confirmación y la recuperación salen por Resend, llegan a buzones externos y pasan las comprobaciones de autenticación del dominio.

### Fase 5 — Despliegue y operación
- Deploy en Hostinger, HTTPS, redirecciones, variables de entorno de producción.
- Configurar la cuenta vendedora y los datos de retiro de Gumroad en Colombia. Confirmar verificación, moneda de liquidación, comisiones y canal de venta en el panel. El precio de catálogo sigue en USD. Gumroad publica retiros bancarios en COP para Colombia. [Retiros de Gumroad](https://gumroad.com/help/article/13-getting-paid) · [Configuración para Colombia](https://gumroad.com/help/article/260-your-payout-settings-page) · [Comisiones](https://gumroad.com/help/article/66-gumroads-fees)
- Verificar el total mostrado al comprador. Gumroad declara que recauda y remite los impuestos indirectos sobre ventas donde le corresponde como comerciante registrado. [Precios e impuestos de Gumroad](https://gumroad.com/pricing)
- Registrar las suscripciones productivas, validar que el cron y el remitente funcionan desde Hostinger y repetir la prueba oficial con un producto aislado de los beats en venta. Gumroad indica usar **Test purchase** para probar productos propios. [Pruebas de Gumroad](https://gumroad.com/help/article/62-testing-a-purchase)
- Antes de habilitar compras públicas, cumplir los criterios de la fase 4 en el entorno objetivo. Guardar los ZIP y PDF fuera del directorio público y del que se reemplaza al desplegar. Comprobar que sobreviven a un despliegue y que se pueden restaurar junto a MySQL. Aplicar migraciones revisadas en producción y reservar la carga de datos de ejemplo para desarrollo.
- Verificar Search Console y la analítica en el dominio público. Configurar backups automáticos y monitoreo básico.

**Incidencias de compra previstas**

| Síntoma | Comprobación y acción |
| --- | --- |
| Gumroad registra una venta que falta en BITX | Revisar la suscripción y las ejecuciones del cron. Conciliar la venta por API antes de habilitar la entrega. |
| Pago confirmado y correo pendiente | Revisar la cola y el estado del envío en Resend. Reintentar el mismo trabajo desde la cola. El pedido conserva su estado de pago. |
| Enlace de descarga vencido o beat retirado | Usar «Recuperar mi pedido» con el correo del checkout. El comprador recibe un enlace nuevo tras verificar su correo y la vigencia del pedido. |
| Regalo detectado, cobro duplicado, reembolso o disputa | Consultar el estado en Gumroad y seguir el flujo de revisión o revocación de la sección 6.2. Mantener retirado el beat cuando haya una venta o una revisión activa. |

### Fase 6 (opcional) — Crecimiento
- Blog, versión en inglés (`hreflang`), listas de espera/notificaciones de nuevos beats, cupones, bundles.

---

## 13. Criterios de aceptación globales

- [ ] Un beat no puede venderse dos veces, ni con compras simultáneas.
- [ ] El comprador recibe sus archivos tras una venta confirmada por la API autenticada de Gumroad, por webhook o conciliación.
- [ ] El comprador puede recuperar por correo sus compras vigentes aunque los beats se hayan retirado del catálogo.
- [ ] Ningún archivo maestro es accesible por URL pública.
- [ ] Preview funcional sin precargar audio; un solo reproductor activo a la vez.
- [ ] Lighthouse ≥ 90 (Performance, SEO, Accessibility, Best Practices) en home, género y beat.
- [ ] JSON-LD válido (Rich Results Test) en home, FAQ y beat.
- [ ] Sitio responsive (móvil primero) y usable con teclado.
- [ ] Todo el contenido en español.
- [ ] `README.md` con instalación, variables de entorno y comandos para ejecutar y desplegar el proyecto.

---

## 14. Variables de entorno (`.env.example`)

```env
SITE_URL=https://tu-dominio.com
DATABASE_URL=mysql://user:pass@host:3306/bitx
PAYMENT_PROVIDER=gumroad
GUMROAD_ACCESS_TOKEN=
GUMROAD_SELLER_ID=
GUMROAD_WEBHOOK_PATH_SECRET=
MAIL_PROVIDER=resend
MAIL_FROM="BITX MUSIC <hola@tu-dominio.com>"
RESEND_API_KEY=
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
PRIVATE_STORAGE_DIR=./storage/private
DOWNLOAD_TOKEN_TTL_DAYS=14
DOWNLOAD_MAX_PER_GRANT=10
RECOVERY_TOKEN_TTL_MINUTES=15
ADMIN_EMAIL=
ADMIN_PASSWORD_HASH=
SESSION_SECRET=
```

---

## 15. Decisiones abiertas (resolver con el dueño)

1. Tipo de plan de Hostinger (Node.js Web App vs VPS) y límites de almacenamiento.
2. Definir el remitente de soporte y el dominio de envío que se verificará en Resend. Si se usa el respaldo SMTP, confirmar la vigencia y cuota del buzón en hPanel.
3. Texto legal de la licencia (exclusiva, transferencia de derechos, restricciones).
4. Política de URLs de beats vendidos a largo plazo.
5. Almacenamiento de archivos: disco del servidor ahora vs. R2/B2 más adelante.
6. ¿Panel admin web o CLI en la fase 3?
7. Logo definitivo (hay wordmark provisional) y tag de voz para los previews. La paleta, tipografía y estilo ya están definidos en la sección 4.1.
8. Idiomas: ¿solo español o también inglés (mercado de productores internacionales)?

---

## 16. Primer mensaje sugerido para el agente

> Lee `BITX-MUSIC-arquitectura.md` y revisa qué fases cubre el repositorio. Completa la primera fase pendiente. Usa la sección 4.1 para el diseño y las secciones 6 y 12 para la integración de Gumroad. Antes de codificar, confirma las **decisiones abiertas** que bloqueen esa fase. Entrega un resumen corto y cómo ejecutar y verificar el trabajo.
