# BITX MUSIC

Tienda de beats exclusivos. Cada beat tiene un precio base de $60 USD y se vende una sola vez. El proyecto usa Astro, Tailwind, MySQL y Drizzle.

El repositorio incluye el sitio público, el catálogo y el reproductor de previews. El plan de trabajo y las decisiones técnicas están en [BITX-MUSIC-arquitectura.md](BITX-MUSIC-arquitectura.md).

## Desarrollo local

Necesitas Node.js 22 o 24 y npm. Para usar MySQL en local, inicia Docker Desktop con Docker Compose. También puedes usar una instancia MySQL existente y ajustar `DATABASE_URL`.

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

El catálogo se gestiona desde `/admin` (no hay CLI). El acceso usa una sesión firmada con `SESSION_SECRET` y una contraseña verificada con scrypt (`ADMIN_PASSWORD_HASH`).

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
5. Pulsa **Deploy**. Comprueba HTTPS, `/beats`, `/sitemap.xml` y `/admin`. En el panel, crea un borrador y guarda una portada y un audio marcado de prueba. Después de un redespliegue, confirma que se conservan el borrador y sus archivos. Gumroad y la entrega al comprador están pendientes, de modo que esta comprobación cubre la web y el catálogo.

Antes de habilitar la escucha pública con tráfico real, confirma con Hostinger si la restricción contractual sobre streaming de audio comercial se aplica a los MP3 completos que sirven los reproductores del catálogo. [Acuerdo de hosting, sección 5](https://www.hostinger.com/co/legal/acuerdo-hosting)
