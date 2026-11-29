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

Si ya tenías la base creada antes de la Fase 3, aplica la migración nueva (añade `beats.private_wav_path`):

```powershell
docker exec -i bitx-mysql mysql -ubitx -pbitx bitx < drizzle/0001_fresh_madelyne_pryor.sql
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

## Despliegue

En Hostinger, configura una aplicación Astro con backend. Define `SITE_URL` y `PUBLIC_CONTACT_EMAIL` antes de compilar y suministra `DATABASE_URL` en el servidor. Construye con `npm run build` y usa `npm start` (`server.mjs`) como punto de entrada. Verifica HTTPS, la conexión a MySQL y el acceso al catálogo. [Despliegue de Node.js en Hostinger](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)
