# Kodra · Sistema de Gestión Integral

Panel interno, portal de clientes, sitio público, API de clientes y API de finanzas sobre **una sola base de datos** (PostgreSQL 16).

## Documentación

- [Arquitectura, modelo de datos y plan](docs/ARQUITECTURA.md)
- [Guía de uso](docs/GUIA-DE-USO.md)
- [Integraciones: SSO, API de Clientes y API de Finanzas](docs/INTEGRACIONES.md)
- [Seguridad](docs/SEGURIDAD.md)

| Superficie | Dónde | Quién |
|---|---|---|
| Panel interno | `APP_URL/` | Socios administradores (todo) y colaboradores (sólo sus proyectos) |
| Portal de clientes | `APP_URL/portal` | Usuarios de cada empresa cliente, aislados por cliente |
| SSO desde el sistema del cliente | `APP_URL/sso?token=…` | Pase de un solo uso, vida máxima 120 s |
| API de clientes (lectura) | `APP_URL/api/clientes/v1/…` | Token firmado por el servidor del cliente, vida máxima 600 s |
| API de finanzas | `APP_URL/api/finanzas/v1/…` | API keys creadas en Configuración › API |
| Sitio público | `PUBLIC_SITE_URL/` (dominio propio) | Cualquiera; sólo contenido publicado |

## Puesta en marcha con Docker (recomendado)

```bash
cp .env.example .env
# completar como mínimo:
#   POSTGRES_PASSWORD   (clave de la base)
#   APP_ENCRYPTION_KEY  (openssl rand -base64 32)  ← sin ella la app no arranca en producción
#   SOCIO1..3_NOMBRE / SOCIO1..3_EMAIL y SEED_PASSWORD_INICIAL
docker compose up -d --build
```

Al iniciar, el contenedor `app` **aplica las migraciones automáticamente** (`prisma migrate deploy`) y corre el seed idempotente (crea los 3 socios, la sociedad, categorías y servicios base sólo si no existen).

- Panel: http://localhost:3000 (entrar con el email de un socio y `SEED_PASSWORD_INICIAL`, y cambiarla al primer ingreso; se puede activar 2FA TOTP en *Mi cuenta*).
- Sitio público: http://kodra.localhost:3000
- Correos de prueba (Mailpit): http://localhost:8025

Servicios del compose: `db` (PostgreSQL), `app` (Next.js), `worker` (tareas programadas), `backup` (pg_dump diario en `./backups`, conserva `BACKUP_KEEP_DAYS` días) y `mailpit` (sólo para pruebas; en producción configurar `SMTP_*` reales).

## Variables de entorno

| Variable | Para qué |
|---|---|
| `POSTGRES_PASSWORD`, `DATABASE_URL` | Base de datos. En compose la URL se arma sola. |
| `APP_ENCRYPTION_KEY` | Clave AES-256-GCM (32 bytes en base64) que cifra secretos de proyectos y semillas 2FA. **Guardarla fuera del servidor**: sin ella no se pueden leer esos secretos. |
| `APP_URL`, `APP_HOST` | Dominio del panel, portal y APIs. |
| `PUBLIC_SITE_URL`, `PUBLIC_SITE_HOST` | Dominio del sitio público. En ese host sólo se sirve el sitio. |
| `TZ_ESTUDIO`, `TZ` | Zona horaria (America/Argentina/Tucuman). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Correo saliente (alertas, resumen semanal, leads, accesos al portal). Si falta, los correos quedan registrados como "SMTP no configurado". |
| `COTIZACION_URL` | Fuente de la cotización del dólar (dolarapi.com). La "casa" se elige en Configuración. |
| `COOKIE_SECURE` | `true` detrás de HTTPS. |
| `SESSION_DAYS` | Duración de la sesión. |
| `SOCIOn_NOMBRE`, `SOCIOn_EMAIL`, `SEED_PASSWORD_INICIAL` | Socios iniciales (n = 1, 2, 3). |

## Producción con dos dominios (Caddy)

`docker/Caddyfile.example` deja HTTPS automático para los dos dominios apuntando al mismo contenedor. El middleware decide qué se sirve según el `Host`:

- En el dominio público sólo existen el sitio, `/api/web/contacto` y los recursos publicados. El panel, el portal y las APIs devuelven 404 ahí.
- En el dominio del panel se envía `X-Robots-Tag: noindex`.

Poner `COOKIE_SECURE=true` y actualizar `APP_URL`/`APP_HOST`/`PUBLIC_SITE_URL`/`PUBLIC_SITE_HOST` con los dominios reales.

## Worker (tareas programadas)

`node dist/worker.js` (servicio `worker`). Cada ejecución queda en *Configuración › Automatización*, con lock en la base para que nunca corran dos a la vez.

| Tarea | Cuándo | Qué hace |
|---|---|---|
| Diaria | 07:00 (y al arrancar si no corrió hoy) | Cotización, cargos mensuales de planes, cobros vencidos/por vencer, renovaciones, correo de alertas |
| Monitores | cada minuto | Chequeos HTTP y SSL, incidentes y avisos de caída y restablecimiento |
| Semanal | lunes 08:00 | Resumen semanal por correo a los socios |
| Limpieza | 03:30 | Sesiones vencidas, límites de tasa, historial viejo de monitoreo |

## Integración SSO y API de clientes

En la ficha del proyecto, sección **Acceso**, se activan SSO y API, se revela o rota la clave secreta del proyecto y se copia el ejemplo en Node.

- Tokens HS256 firmados con la clave del proyecto. `iss` = ID del proyecto y `role` = `admin`.
- SSO: `aud=kodra-sso`, `jti` único, `sub`, `email`, vida ≤ 120 s; un pase usado no se acepta de nuevo.
- API: `aud=kodra-api-clientes`, vida ≤ 600 s. Un token de SSO no sirve para la API ni al revés.
- Desde la misma sección se pueden generar pases y tokens de prueba y usar el probador de tokens.
- Especificación: `GET /api/clientes/v1/openapi.json`.

## API de finanzas

Las keys se crean en *Configuración › API* (lectura o lectura/escritura). Se muestran **una sola vez** y en la base sólo queda su hash.

```bash
curl -H "Authorization: Bearer kodra_fin_…" "$APP_URL/api/finanzas/v1/movimientos?mes=2026-12"
```

- Filtros: `mes=AAAA-MM`, o `desde`/`hasta` (máximo 366 días), `tipo`, `estado`, `proyecto`, `socio` y `categoria`.
- Alta idempotente con `idExterno` o con el header `Idempotency-Key`.
- Límite de 120 pedidos por minuto por key, con headers `X-RateLimit-*`.
- Especificación: `GET /api/finanzas/v1/openapi.json`.

## Desarrollo local sin Docker

```bash
npm install
cp .env.example .env        # DATABASE_URL apuntando a un Postgres 16 local
npx prisma migrate deploy && npm run db:seed
npm run dev                 # panel en :3000
npm run worker:dev          # en otra terminal
npm run typecheck
```

## Respaldos y restauración

El servicio `backup` genera a diario `./backups/kodra-AAAAMMDD-HHMM.dump` (formato `pg_dump -Fc`). Los logos e imágenes se guardan en la base, así que quedan incluidos. Para restaurar:

```bash
docker compose cp backups/kodra-XXXX.dump db:/tmp/r.dump
docker compose exec db pg_restore -U kodra -d kodra --clean --if-exists /tmp/r.dump
```

Guardar `APP_ENCRYPTION_KEY` aparte, junto con los respaldos: sin esa clave no se pueden leer los secretos cifrados.
