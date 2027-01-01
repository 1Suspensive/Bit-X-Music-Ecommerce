# BITXMUSIC

Tienda de beats exclusivos. Cada beat tiene un precio base de $60 USD y se vende una sola vez. El proyecto usa Astro, Tailwind, MySQL y Drizzle.

El repositorio incluye el sitio público, el catálogo y el reproductor de previews. El plan de trabajo y las decisiones técnicas están en [BITX-MUSIC-arquitectura.md](BITX-MUSIC-arquitectura.md).

## Identidad visual

El sistema de 2026 usa negro `#000000`, blanco `#FFFFFF`, gris `#414545` y morado `#BD77F7`. Cormorant Unicase se sirve localmente para títulos y Consolas se usa para texto y controles con alternativas monoespaciadas. La portada combina el lema en tres líneas, la órbita de tinta y la onda animada sobre un fondo de ancho completo. El selector del encabezado guarda la elección de tema claro u oscuro en `localStorage` bajo la clave `bitx-theme`.

Los recursos están en `public/brand/`, los tokens en `src/styles/global.css` y las variantes del logotipo en `src/components/Logo.astro`. Consulta la [sección 4.1 de la arquitectura](BITX-MUSIC-arquitectura.md#41-identidad-visual-y-diseño-definido) para los usos de marca y movimiento.

## Desarrollo local

Necesitas Node.js 22.23.4 o superior y npm. En Hostinger usa Node.js 24. Para usar MySQL en local, inicia Docker Desktop con Docker Compose. También puedes usar una instancia MySQL existente y ajustar `DATABASE_URL`.

Desde la raíz del proyecto, instala las dependencias y crea `.env` si todavía no existe. Los ejemplos usan PowerShell.

```powershell
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Para preparar una base local de desarrollo con los datos de ejemplo, ejecuta lo siguiente.

```powershell
npm run db:up
npm run db:push
npm run db:seed
```

Si la base local ya existía y le falta `beats.private_wav_path`, aplica la migración `0001` una sola vez:

```powershell
Get-Content -Raw -LiteralPath drizzle/0001_fresh_madelyne_pryor.sql |
  docker exec -i bitx-mysql mysql -ubitx -pbitx bitx
```

El archivo de ejemplo ya apunta a la base `bitx` del contenedor en el puerto `3306`. `db:push` aplica el esquema directamente a la base configurada. **`db:seed` borra y vuelve a cargar el catálogo y elimina los pedidos, permisos y registros de descarga existentes.** Usa ambos comandos con una base local de desarrollo. `npm run db:down` detiene y elimina los contenedores de Compose y conserva el volumen de MySQL.

```powershell
npm run dev
```

Abre [el sitio local](http://localhost:4321) y [el catálogo](http://localhost:4321/beats). El catálogo actual usa datos de ejemplo si MySQL está vacío o no responde. Para probar el acceso a datos puedes usar `npm run db:studio` o abrir [phpMyAdmin](http://localhost:8080) mientras Compose esté activo.

## Panel de administración

El catálogo se gestiona desde `/admin` (no hay CLI). El acceso usa una sesión revocable de dos horas con huella en MySQL y una contraseña verificada con scrypt (`ADMIN_PASSWORD_HASH`). El cron crea la tabla `admin_sessions` y elimina sesiones caducadas. El login limita los intentos por IP y cuenta.

1. Genera el hash de tu contraseña (mínimo 8 caracteres) y copia la salida en `.env`:

   ```powershell
   npm run admin:hash -- "tu-contraseña-segura"
   ```

2. Define `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` y `SESSION_SECRET` (cadena aleatoria de 32+ bytes) en `.env`.

3. Entra a [http://localhost:4321/admin](http://localhost:4321/admin).

Desde el panel puedes:

- Crear un beat como borrador con título, género, BPM, tono, mood, tags, precio y descripción.
- Subir portada (WebP/JPG/PNG/AVIF), preview MP3, waveform (JSON de picos), master WAV y paquete `package.zip`. Portada, preview y waveform se guardan en `storage/public` y se sirven en `/media/...`; el WAV y el ZIP quedan en `storage/private`, fuera de `public/`.
- Publicar (solo si tiene portada y preview), volver a borrador o archivar. Los beats vendidos no se editan ni vuelven al catálogo.
- Previsualizar y descargar los recursos de cada beat desde la página de detalle: portada, preview MP3 y waveform inline; master WAV (con reproductor in-page) y paquete ZIP mediante un endpoint privado que exige sesión y solo sirve archivos asociados a ese beat.
- Eliminar borradores.
- Crear géneros con color de acento y descripción SEO.

Las reglas de visibilidad se aplican en todos los endpoints y páginas: `draft` y `archived` no aparecen en el catálogo, la búsqueda, las landings de género ni el sitemap; `sold` mantiene su ficha con estado "Vendido" y sin acción de compra.

Para la escucha pública, sube el beat completo con el tag de voz ya integrado. El reproductor usa el archivo directamente al pulsar ▶. El panel guarda el audio tal como lo subes, sin requerir FFmpeg. Si tienes un waveform, sube su JSON por separado.

`astro.config.mjs` deriva `security.allowedDomains` de `SITE_URL` para que el adaptador Node conserve host y puerto reales y la protección CSRF de Astro acepte los formularios del panel. Mantén `SITE_URL` igual al dominio (y puerto) desde el que se accede al sitio; si cambia, las peticiones `POST` del panel se rechazan como cross-site.

## Configuración

| Variable | Uso actual |
| --- | --- |
| `SITE_URL` | URL del sitio para canonicals, Open Graph y sitemap. Usa `http://localhost:4321` en desarrollo y el dominio HTTPS definitivo al compilar para producción. |
| `DATABASE_URL` | Conexión a MySQL para el catálogo y los comandos de Drizzle. |
| `PUBLIC_CONTACT_EMAIL` | Dirección pública de contacto mostrada en el sitio. |
| `ADMIN_EMAIL` | Correo del administrador del panel. |
| `ADMIN_PASSWORD_HASH` | Hash scrypt generado con `npm run admin:hash`. |
| `SESSION_SECRET` | Secreto para firmar la cookie de sesión del panel (32+ bytes). |
| `PUBLIC_STORAGE_DIR` | Carpeta de archivos públicos subidos desde el panel (por defecto `./storage/public`). |
| `PRIVATE_STORAGE_DIR` | Carpeta de archivos maestros privados (por defecto `./storage/private`). |

Copia los valores locales de [`.env.example`](.env.example). Guarda las credenciales reales en `.env` o en las variables del servidor.

## Comprobaciones y compilación

```powershell
npm run check
npm run lint
npm run build
node --env-file=.env ./server.mjs
```

El último comando arranca la compilación con las variables de `.env` y aplica las cabeceras de seguridad a las páginas y los archivos estáticos. En un entorno que ya inyecta las variables, usa `npm start`.

## Despliegue en Hostinger Unlimited

1. En hPanel, abre **Sitios web → Añadir sitio web → Aplicación web**. Elige el dominio o subdominio, selecciona **Importar repositorio Git** y autoriza a Hostinger para el repositorio `1Suspensive/Bit-X-Music-Ecommerce`. Selecciona `main` como rama. Con el despliegue automático activado, un push a esa rama vuelve a publicar la aplicación. [Guía de aplicaciones Node.js de Hostinger](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)
2. En **Bases de datos**, crea una base MySQL y asígnale un usuario. En phpMyAdmin, selecciona la base vacía e importa [`drizzle/bitx-schema.sql`](drizzle/bitx-schema.sql). Si importas un respaldo de una base existente, conserva su estructura y aplica únicamente las migraciones que falten. `db:seed` queda reservado para bases locales de ejemplo. [MySQL para Node.js](https://www.hostinger.com/support/connecting-a-hostinger-mysql-database-to-a-node-js-application/)
3. En **Build settings**, usa **Astro con backend**, **Node.js 24**, **npm**, raíz del repositorio y `npm run build`. Cuando estén disponibles, usa `dist` como directorio de salida y `npm start` como comando de inicio o `server.mjs` como archivo de entrada. Si el preset no deja seleccionar el archivo de entrada, usa **Other** con esos mismos valores para conservar el servidor que aplica las cabeceras de seguridad. Hostinger asigna el puerto. [Configuración de despliegue](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)
4. Antes de desplegar, añade las variables siguientes en hPanel. Usa el dominio exacto, con HTTPS, para que el panel acepte las peticiones de guardado.

   | Variable | Valor de producción |
   | --- | --- |
   | `SITE_URL` | `https://tu-dominio.com` o el subdominio que estás desplegando. |
   | `PUBLIC_CONTACT_EMAIL` | Correo de contacto visible en la web. |
   | `NODE_ENV` | `production`. |
   | `DATABASE_URL` | `mysql://USUARIO:CONTRASEÑA@127.0.0.1:3306/BASE`. Usa los nombres completos de hPanel y codifica como URL los caracteres especiales de la contraseña. |
   | `ADMIN_EMAIL` | Correo de acceso al panel. |
   | `ADMIN_PASSWORD_HASH` | Valor completo generado por `npm run admin:hash`. |
   | `SESSION_SECRET` | Un secreto aleatorio. Puedes generarlo localmente con `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. |
   | `PUBLIC_STORAGE_DIR` | Ruta absoluta persistente, por ejemplo `/home/USUARIO/domains/DOMINIO/bitx-storage/public`. |
   | `PRIVATE_STORAGE_DIR` | Ruta absoluta persistente, por ejemplo `/home/USUARIO/domains/DOMINIO/bitx-storage/private`. |

   Crea los dos directorios de almacenamiento fuera de `hbuilds/` y `public_html` con el Administrador de archivos o SSH. Si migras beats locales con archivos cargados desde el panel, copia el contenido de `storage/public` y `storage/private` a sus rutas respectivas junto con la base de datos. Hostinger reemplaza los directorios que gestiona al redesplegar. [Estructura de archivos del despliegue](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)
5. Pulsa **Deploy**. Comprueba HTTPS, `/beats`, `/sitemap.xml` y `/admin`. En el panel, crea un borrador y guarda una portada y un audio marcado de prueba. Después de un redespliegue, confirma que se conservan el borrador y sus archivos. Valida el circuito de pagos en un entorno separado antes de habilitarlo.

Antes de habilitar la escucha pública con tráfico real, confirma con Hostinger si la restricción contractual sobre streaming de audio comercial se aplica a los MP3 completos que sirven los reproductores del catálogo. [Acuerdo de hosting, sección 5](https://www.hostinger.com/co/legal/acuerdo-hosting)

## Gumroad, entrega y recuperación

### Base de datos y configuración

1. En una base vacía, usa `npm run db:migrate` con `DATABASE_URL` del entorno. Si la base ya tiene las migraciones 0000 y 0001 aplicadas mediante phpMyAdmin y carece del historial de Drizzle, respáldala y aplica únicamente [0002_gumroad_payments.sql](drizzle/0002_gumroad_payments.sql) desde el mismo panel. Antes de migrar una base con pedidos existentes, comprueba que cada combinación de proveedor y referencia es única.
2. Define `SITE_URL` con el origen HTTPS y `PRIVATE_STORAGE_DIR` con almacenamiento persistente fuera de la carpeta pública. La versión aprobada del contrato está en src/lib/payments/contract.ts. La página /licencia y el PDF usan el mismo texto. El cron instala la tabla de aceptaciones. El checkout registra nombre, huella del correo y versión durante 48 horas. Al verificar la venta se guarda una copia del contrato en el pedido. Si la compra es directa o los datos no coinciden, el comprador acepta desde su enlace privado antes de descargar. Guarda copias de seguridad de MySQL, los ZIP y los PDF.
3. Guarda el token de la aplicación en `GUMROAD_ACCESS_TOKEN` como variable privada. Para sincronizar el catálogo necesita permisos de lectura y `edit_products`. Obtén el ID del vendedor con `npm run payments -- account` y ponlo en `GUMROAD_SELLER_ID`. Para hallar un producto por enlace, consulta `GET /v2/products` con el token del servidor y compara `short_url` con la URL de **Share → Copy URL**. [API de Gumroad](https://gumroad.com/api)
4. Genera un secreto distinto por entorno con `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` e introdúcelo como `GUMROAD_WEBHOOK_PATH_SECRET`. Configura `MAIL_PROVIDER=resend`, `MAIL_FROM` con un remitente del dominio verificado y `RESEND_API_KEY`. Para usar SMTP de Hostinger, configura `MAIL_PROVIDER=smtp` y las variables `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` y `SMTP_PASS`.
5. Mantén `PAYMENTS_ENABLED=false` durante la preparación. Excluye los enlaces de recuperación y descarga, el endpoint de avisos y su clave de registros públicos, analítica y caché compartida. Los avisos con la marca `test` se registran como prueba y no generan pedidos.

### Validación aislada

1. Prepara un sitio HTTPS de pruebas con otra base, otro almacenamiento y un remitente de prueba. El beat interno local se llama `bitx-beat-prueba-gumroad`. Su contraparte es [fimiyn](https://bitxmusic.gumroad.com/l/fimiyn), ID `JMG6udoCOXmWXx8ZjYhrTw==`. Usa exclusivamente archivos sintéticos para este producto.
2. Carga el ZIP privado en la ficha de prueba. Para preparar el fixture local desde cero, usa una base local dedicada `bitx_phase4_test`, define `BITX_PAYMENT_FIXTURE=true` y ejecuta `npm run payments:fixture`.
3. Ejecuta `npm run payments -- bind SLUG PRODUCT_ID URL`. El comando contrasta el vendedor, el enlace, el precio, el inventario y el ZIP antes de guardar la asociación. En Gumroad, verifica el límite total de una unidad, la ausencia de regalos y descuentos y la exclusión de Discover. Añade en **Content** el enlace a `https://DOMINIO-DE-PRUEBAS/recuperar-pedido`.
4. Con los avisos accesibles por HTTPS, ejecuta `npm run payments -- subscribe`. Programa `npm run payments -- work` una vez por minuto con las mismas variables privadas y el mismo almacenamiento del servidor. El worker serializa las ejecuciones por base y se encarga de conciliación, despublicación, PDF y correo. Si tu plan de hosting ejecuta el cron en un proceso separado, asegúrate de que ese proceso tenga acceso al mismo MySQL y almacenamiento privado.
5. Activa `PAYMENTS_ENABLED=true` solo en pruebas. Si Gumroad exige publicar el borrador para abrir el checkout, publícalo durante esa verificación. Usa la sesión de vendedor y el aviso de compra de prueba de Gumroad. Al terminar, despublica el producto. Comprueba el enlace de recuperación y la recepción de eventos en el entorno objetivo. La compra oficial de prueba puede no aparecer como una venta verificable por API. Los escenarios de pedidos, revocación y disputa se ejercitan además con datos ficticios. [Compra de prueba](https://gumroad.com/help/article/62-testing-a-purchase)

Para las pruebas automatizadas, apunta `BITX_TEST_MYSQL_URL` a una base local descartable llamada `bitx_phase4_spec` y ejecuta `npm test`. La suite aplica las migraciones y simula Gumroad y Resend. Prueba la verificación del producto y la venta, el checkout, la repetición de avisos, la recuperación, las descargas y la revocación.

### Ensayo controlado en bitxmusic.com

- Configura `PAYMENTS_TEST_ONLY=true` en hPanel para limitar el checkout a `bitx-beat-prueba-gumroad`. Conserva las variables de entorno existentes. Para Gumroad usa un token nuevo. El modo de prueba genera un PDF que identifica el audio como sintético.
- Tras desplegar `main` y respaldar la base MySQL, ejecuta `npm run payments -- prepare-official-test` desde la aplicación desplegada con su configuración privada. Este comando aplica la migración 0002 sobre el esquema existente, crea la ficha con el ZIP sintético, comprueba la configuración de `fimiyn` y registra los webhooks. El catálogo puede seguir usando su esquema anterior mientras se aplica la migración.
- En Hostinger, crea el cron de tipo **Node.js** y pon `scripts/cron-payments.mjs` en el campo del script. hPanel añade la ruta al despliegue y carga su archivo privado con `--env-file`. El cron prepara la ficha y comprueba los cuatro avisos HTTPS cuando `PAYMENTS_TEST_ONLY` y `PAYMENTS_ENABLED` están en `true` y la clave del webhook es válida. En producción, programa el comando `work` para procesar entregas incluso si se suspenden temporalmente nuevas compras. [Cron en Hostinger](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/)
- `npm run payments -- verify-webhooks` pide un aviso sintético a Gumroad y comprueba la recepción de cada evento. `npm run payments -- verify-mail CORREO` comprueba que el proveedor acepta un mensaje al buzón de prueba elegido.
- El panel `/admin` muestra el último aviso de compra de prueba de `fimiyn` y el estado de la entrega. El cron contrasta el aviso con la venta individual por API, exige la identidad del vendedor y el producto de prueba y descarta los avisos sintéticos. La compra de prueba no consume inventario ni crea una orden pagada. El comprador puede recuperar el ZIP sintético y la licencia de prueba mientras esté activo el modo de prueba.
- El enlace inicial de compra dura 24 horas y se usa una sola vez. Para pedidos vigentes, `/recuperar-pedido` envía un enlace nuevo al correo de compra con la duración de `RECOVERY_TOKEN_TTL_MINUTES` (15 minutos por defecto). Al confirmar el acceso se abre una sesión de 30 minutos.

### Activación y operación

Tras verificar el checkout y la entrega desde HTTPS y la recepción real de correo, repite la configuración con la base, las credenciales y la licencia aprobada. Confirma con Gumroad que el método de pruebas cubre el inventario concurrente y el acceso directo al producto antes de habilitar ventas exclusivas al público.

### Sincronización desde el panel

1. Aplica `0003_gumroad_admin_sync.sql` con `npm run payments -- sync-schema` sobre el esquema de pagos existente. El cron de Hostinger con pagos habilitados y el comando `work` también aplican esta migración aditiva si falta.
2. En **Nuevo beat**, guardar crea un borrador digital en Gumroad con precio fijo de USD 60, una unidad y el enlace a Recuperar pedido. Para reutilizar una oferta, pega su URL base. Las fichas previas se vinculan desde su editor. La CLI `npm run payments -- bind SLUG PRODUCT_ID URL` sigue disponible.
3. **Guardar cambios** sincroniza título, descripción y etiquetas por ID. El slug es local. El ZIP y la licencia se entregan desde BITXMUSIC. Si se pierde una respuesta, **Reintentar** busca la referencia estable de creación antes de enviar otra solicitud. Un producto solo puede pertenecer a una ficha.
4. **Publicar en BITXMUSIC y Gumroad** verifica los archivos, la licencia, el vendedor, el precio y el inventario. Requiere `PAYMENTS_ENABLED=true` y, para productos comerciales, `PAYMENTS_TEST_ONLY=false`. En modo de prueba se pueden preparar borradores, pero solo `fimiyn` tiene checkout habilitado. Pasar a borrador o archivar retira la oferta.

El checkout comercial excluye el producto sintético `fimiyn`. El servidor comprueba la licencia y el ZIP antes de redirigir a Gumroad. Con JavaScript activo, Gumroad abre en una pestaña nueva y la ficha original consulta el estado de entrega durante un máximo de diez minutos. Tras la venta verificada y el envío del correo, la ficha pasa a **Pedido confirmado**. El acceso a los archivos sigue requiriendo el enlace privado de 24 horas. Las compras de prueba del vendedor se separan de los pedidos pagados y de los ingresos.

- `npm run payments -- orders` muestra pagos y casos en revisión. `npm run payments -- resend ID` envía acceso al correo del pedido vigente.
- Para retirar la oferta, usa el panel o `npm run payments -- archive SLUG`. Antes de tramitar un reembolso manual, confirma que el producto esté despublicado en Gumroad. Tras el reembolso, verifica que el pedido figure como `refunded` y el acceso se haya revocado. Un pedido vendido conserva su ZIP y PDF en almacenamiento privado.
- Si hay que detener las nuevas compras, pon `PAYMENTS_ENABLED=false` y despublica en Gumroad las ofertas que deban quedar cerradas. Mantén el worker para conciliar los pagos ya realizados y completar su entrega.
