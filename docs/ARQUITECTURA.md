# Kodra · Sistema de Gestión Integral — Arquitectura, modelo de datos y plan

> Documento vivo. El esquema completo y ejecutable está en `prisma/schema.prisma`; la
> primera migración en `prisma/migrations/`.

## 1. Arquitectura técnica

**Un monolito modular en TypeScript** sobre una única base PostgreSQL, con dos procesos
(web + worker) construidos desde la misma imagen Docker.

| Capa | Elección | Por qué |
|---|---|---|
| Web + API | **Next.js 15 (App Router) + React 19** | Un solo código para panel, portal, sitio público y APIs. Server Components + Server Actions: la lógica y el RBAC viven en el servidor. |
| Datos | **PostgreSQL 16 + Prisma 6** | Relacional, transacciones para el motor financiero, `Decimal` exacto para dinero, migraciones versionadas (`prisma migrate deploy` al arrancar). |
| Estilos | **Tailwind CSS 3** con tokens de marca Kodra | Dark mode por defecto, `tabular-nums` para cifras. |
| Jobs | **Worker Node (node-cron)** en contenedor aparte | Cotización diaria, mensualidades, alertas, monitores HTTP/SSL cada minuto, resumen semanal. Cada corrida queda en `JobRun`; un lock de Postgres (`pg_try_advisory_lock`) evita ejecuciones dobles. |
| Seguridad | bcrypt (12 rondas), sesiones opacas en BD con cookie `HttpOnly`/`SameSite=Lax`, TOTP RFC 6238 propio, AES-256-GCM para secretos de proyecto y 2FA, `jose` (HS256) para pases SSO y tokens de API | Sin dependencias abandonadas; secretos nunca en texto plano. |
| Documentos | **pdf-lib** | Recibos y comprobantes PDF con numeración correlativa (`Secuencia` con bloqueo de fila). |
| Correo | **nodemailer** (SMTP; Mailpit incluido en compose para desarrollo) | Alertas de caída, leads, resumen semanal. |
| Despliegue | **Docker Compose**: `db`, `app`, `worker`, `mailpit` (+ `Caddyfile` de ejemplo para TLS y los dos dominios) | `app` ejecuta migraciones + seed idempotente antes de iniciar. |

### Superficies sobre la misma base

```
                       ┌────────────────────────── Next.js (contenedor app) ─────────────────────────┐
 gestion.kodra.com ──▶ │ /            Panel interno (SOCIO, COLABORADOR)      RBAC en cada acción     │
                       │ /portal      Portal del cliente (CLIENTE, aislado por clienteId)            │
                       │ /api/clientes/v1/*   API de Clientes (JWT aud=kodra-api-clientes, ≤10 min) │
                       │ /api/finanzas/v1/*   API de Finanzas (API Key hasheada, read | read/write) │
 kodra.com  ─────────▶ │ middleware por Host ─▶ reescribe a /sitio/* (sitio público)                │
                       └──────────────────────────────────────┬──────────────────────────────────────┘
                                                              │ Prisma
             worker (node-cron) ───────────────────────▶  PostgreSQL 16  ◀── backups (incluye logos)
```

* El middleware decide la superficie por **dominio** (`PUBLIC_SITE_HOST` vs `APP_HOST`).
  El dominio administrativo responde siempre con `X-Robots-Tag: noindex, nofollow` y
  `robots.txt` que bloquea todo (RF-WEB-07). El sitio público no expone rutas del panel.
* El aislamiento del portal se aplica en el servidor: cada consulta del portal filtra por el
  `clienteId` de la sesión; nunca se acepta un `clienteId` del navegador.
* Las credenciales de una API no sirven en la otra: tokens de clientes son JWT firmados con
  la clave del proyecto y audiencia `kodra-api-clientes`; SSO usa audiencia `kodra-sso`; la API
  de finanzas sólo acepta `Authorization: Bearer kodra_fin_…` contra hashes SHA-256.

### Estructura del código

```
prisma/               schema, migraciones, seed idempotente
src/app/(panel)/      pantallas del panel interno
src/app/portal/       portal de clientes
src/app/sitio/        sitio público (servido por host)
src/app/api/          API de clientes, API de finanzas, SSO, assets, PDF
src/lib/              núcleo: db, auth, rbac, auditoría, dinero, fechas, cotización
src/modules/<dominio> servicios de negocio puros (cobros, finanzas, liquidación, ...)
src/worker/           procesos programados
docker/               entrypoint, Caddyfile
```

Regla: **la lógica de negocio vive en `src/modules`** y es la misma para la UI, las APIs y el
worker, así no hay dos implementaciones de, por ejemplo, el estado de un cobro.

## 2. Modelo de datos (resumen por módulo)

| Módulo | Tablas | Reglas clave |
|---|---|---|
| Seguridad | `User`, `Session`, `LoginAttempt`, `OneTimeToken`, `RateLimitBucket`, `AuditLog` | Rol `SOCIO`/`COLABORADOR`/`CLIENTE`; bloqueo tras N intentos; TOTP cifrado; tokens de activación de un solo uso (hash). |
| Sociedad | `Socio` (1‑3, % participación), `Cuenta` (Caja Común / Socio N), `MovimientoSocio` (retiros y compensaciones), `LiquidacionMensual` (cierre + snapshot) | % por defecto 33,3333 c/u, deben sumar 100. |
| Clientes y proyectos | `Cliente`, `Proyecto`, `ProyectoColaborador`, `BitacoraProyecto`, `Credencial` (solo referencia), `Enlace`, `Asset` | `onDelete: Restrict` impide borrar clientes con datos (RF-CLI-04). |
| Cobros | `Cobro`, `Pago` (cabecera), `PagoItem` (aplicación a cada cobro con cotización y equivalente local), `Documento` + `DocumentoCobro` (recibos/comprobantes correlativos), `Cotizacion`, `Secuencia` | `Cobro.claveUnica` evita duplicar mensualidades y consolidaciones; estado del cobro recalculado en transacción. |
| Planes | `Plan`, `Suscripcion` (tarifa propia, día de cobro), `HistorialTarifa` | Alerta de revisión cada N meses. |
| Cambios | `PedidoCambio` | PEDIDO → PRESUPUESTADO → APROBADO/RECHAZADO → ENTREGADO; aprobación crea el cobro. |
| Costos y renovaciones | `CostoServicio`, `ConsumoCosto`, `Renovacion`, `RenovacionHistorial` | Consumo único por costo y mes; consolidación en un cobro por moneda. |
| Monitoreo | `Monitor`, `ChequeoMonitor`, `IncidenteMonitor` | Incidente tras `umbralFallos` fallos seguidos; cierre automático con duración. |
| Checklists | `PlantillaChecklist(+Item)`, `Checklist(+Item)` | Plantillas por defecto por fase (inicio/entrega). |
| Tareas | `Tarea` | Rango de fechas, horas diarias, hora de inicio opcional, fines de semana. |
| Finanzas | `CategoriaFinanciera`, `MovimientoFinanciero`, `RecurrenciaGasto` | Pagos y cobros de clientes **no se copian**: Finanzas los lee en vivo (sin doble carga). `idExterno` único para idempotencia. |
| APIs y SSO | `ApiKeyFinanzas`, `SsoTokenUso` (jti consumidos) | Secreto mostrado una vez; jti de un solo uso. |
| Sitio web | `Configuracion` (textos y contacto), `MiembroEquipo`, `ServicioWeb`, `Lead` | Solo se publican proyectos/clientes con `publicable = true`. |
| Automatización | `JobRun`, `EmailLog` | Trazabilidad de cada proceso y envío. |

### Cálculo de la liquidación mensual (RF-SOC-02/03)

Para el mes calendario `M` (día 1 al último día, zona `America/Argentina/Tucuman`), todo en ARS:

1. **Ingresos realizados** = pagos de clientes acreditados en `M` (valuados a la cotización del
   día del pago) + entradas manuales realizadas en `M`.
2. **Gastos operativos** = salidas realizadas en `M`.
3. **Neto distribuible** = 1 − 2. **Participación** de cada socio = neto × %.
4. **Reintegros**: salidas pagadas desde la cuenta de un socio (de su bolsillo) se le devuelven.
5. **Dinero ya en su poder**: cobros/entradas que ingresaron a la cuenta personal de un socio.
6. **Saldo del socio** = participación + reintegros − dinero en su poder − retiros del mes
   ± transferencias de compensación. Positivo: la caja/otros socios le deben; negativo: debe transferir.

## 3. Plan de implementación por etapas

| Etapa | Entregable | RF cubiertos |
|---|---|---|
| **1** | Estructura, Docker/Compose, migraciones automáticas, modelo de datos, seed, tema visual Kodra, PWA base | RF-GEN-01/03/06, base de todo el modelo |
| **2** | Login, límite de intentos, 2FA TOTP, sesiones, RBAC, usuarios, auditoría, configuración de sociedad, clientes y proyectos (ABM, ficha, bitácora, credenciales) | RF-SEG-01..05, RF-GEN-04/05, RF-SOC-01, RF-CLI, RF-PRO-01/02/06..10 |
| **3** | Cobros, pagos (simples y múltiples), cotización, recibos PDF, WhatsApp, planes y mensualidades, cambios, costos, renovaciones, finanzas del mes, recurrencias, liquidación y retiros, panel principal | RF-COB, RF-PLA, RF-CAM, RF-COS, RF-REN, RF-FIN, RF-SOC-02/03, RF-PAN, RF-REP |
| **4** | Kanban con salud, checklists y plantillas, enlaces, monitoreo HTTP/SSL e incidentes, agenda semanal, buscador global | RF-PRO-03..05, RF-CHK, RF-ENL, RF-MON, RF-TAR, RF-BUS, RF-AUT-02 |
| **5** | Portal + SSO, API de Clientes, API de Finanzas + OpenAPI, sitio público, leads, resumen semanal | RF-POR, RF-SSO, RF-API, RF-WEB, RF-AUT-01/03 |
