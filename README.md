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

El archivo de ejemplo ya apunta a la base `bitx` del contenedor en el puerto `3306`. `db:push` aplica el esquema directamente a la base configurada. **`db:seed` borra y vuelve a cargar el catálogo y elimina los pedidos, permisos y registros de descarga existentes.** Usa ambos comandos con una base local de desarrollo. `npm run db:down` detiene y elimina los contenedores de Compose y conserva el volumen de MySQL.

```powershell
npm run dev
```

Abre [el sitio local](http://localhost:4321) y [el catálogo](http://localhost:4321/beats). El catálogo actual usa datos de ejemplo si MySQL está vacío o no responde. Para probar el acceso a datos puedes usar `npm run db:studio` o abrir [phpMyAdmin](http://localhost:8080) mientras Compose esté activo.

## Configuración

| Variable | Uso actual |
| --- | --- |
| `SITE_URL` | URL del sitio para canonicals y metadatos. Usa `http://localhost:4321` en desarrollo y el dominio HTTPS definitivo al compilar para producción. |
| `DATABASE_URL` | Conexión a MySQL para el catálogo y los comandos de Drizzle. |
| `PUBLIC_CONTACT_EMAIL` | Dirección pública de contacto mostrada en el sitio. |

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
