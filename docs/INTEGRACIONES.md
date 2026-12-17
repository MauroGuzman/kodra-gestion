# Integraciones: SSO, API de Clientes y API de Finanzas

Las tres integraciones usan credenciales distintas. Una credencial de una nunca sirve en otra: el servidor la rechaza.

## 1. SSO al portal de clientes

Sirve para que un administrador del sistema del cliente (por ejemplo, el panel de la tienda online que hizo Kodra) entre al portal de Kodra sin escribir contraseña.

**Activación.** En el panel abrí *Proyectos › (proyecto) › Acceso* y marcá *Permitir ingreso al portal por SSO*. Si querés que el usuario del portal se cree solo en su primer ingreso, marcá también *Crear automáticamente*. Después copiá la clave secreta del proyecto. Revelarla queda auditado y se puede rotar en cualquier momento.

**Pase (JWT HS256 firmado con la clave del proyecto):**

| Claim | Valor |
|---|---|
| `iss` | ID del proyecto en Kodra |
| `aud` | `kodra-sso` |
| `sub` | ID del usuario en el sistema del cliente |
| `email` | email del usuario (obligatorio) |
| `name` | nombre (opcional) |
| `role` | `admin`, `administrador` u `owner` (los demás roles se rechazan) |
| `jti` | identificador único; el pase es **de un solo uso** |
| `iat` / `exp` | vida máxima de **120 segundos** |

```js
import { SignJWT } from "jose";
const token = await new SignJWT({ email, name, role: "admin" })
  .setProtectedHeader({ alg: "HS256" })
  .setIssuer(PROYECTO_ID).setAudience("kodra-sso")
  .setSubject(String(usuarioId)).setJti(crypto.randomUUID())
  .setIssuedAt().setExpirationTime("60s")
  .sign(new TextEncoder().encode(process.env.KODRA_SECRETO));
res.redirect(`https://gestion.kodra.com/sso?token=${token}`); // también acepta POST (form)
```

**Resultado:**
- Si el pase es válido, se crea una sesión del portal y el navegador va a la página del proyecto.
- Si falla, vuelve a `/portal/login?error=sso` con el motivo en el header `X-SSO-Error`, y el rechazo queda en la auditoría.
- Hay un límite de 30 intentos por minuto por IP.

En la misma sección del panel hay un botón para **generar un pase de prueba** y un **probador de tokens**, que explica por qué un token no es aceptado.

## 2. API de Clientes (solo lectura)

Le permite al sistema del cliente mostrar su estado de cuenta con Kodra (cobros, pagos, planes y presupuestos).

- La activás en *Proyectos › (proyecto) › Acceso › API*.
- Usa un token JWT HS256 con la misma clave del proyecto: `iss` = ID del proyecto, **`aud` = `kodra-api-clientes`**, `sub`, `role` = admin, y vida máxima de **10 minutos**.
- Se envía en `Authorization: Bearer <token>`.
- Límite de 60 pedidos por minuto por proyecto. Cualquier método de escritura responde 405.

| Recurso | Descripción |
|---|---|
| `GET /api/clientes/v1/resumen` | Saldo pendiente, vencidos y próximos vencimientos |
| `GET /api/clientes/v1/proyectos` | Proyectos del cliente |
| `GET /api/clientes/v1/cobros?estado=todos\|pendientes` | Cobros |
| `GET /api/clientes/v1/pagos` | Pagos registrados |
| `GET /api/clientes/v1/planes` | Planes de mantenimiento vigentes |
| `GET /api/clientes/v1/presupuestos` | Presupuestos de cambios |
| `GET /api/clientes/v1/openapi.json` | Especificación OpenAPI 3 |

Sólo se devuelven datos del cliente dueño del proyecto, nunca notas internas ni credenciales.

## 3. API de Finanzas

Es para automatizaciones propias de Kodra (planillas, bots, conciliaciones).

**Keys.**
- Se crean en *Configuración › API*, con permiso **lectura** o **lectura/escritura**.
- El formato es `kodra_fin_<prefijo>_<secreto>`. Se muestra una sola vez y en la base sólo se guarda su hash SHA-256.
- Se pueden revocar en cualquier momento. Cada uso queda auditado con el nombre de la key.

**Límite.** 120 pedidos por minuto por key. Las respuestas traen los headers `X-RateLimit-Limit`, `X-RateLimit-Remaining` y `X-RateLimit-Reset`; al superarlo se responde 429 con `Retry-After`.

| Método y ruta | Permiso | Descripción |
|---|---|---|
| `GET /movimientos` | lectura | Lista de movimientos con filtros |
| `GET /movimientos/:id` | lectura | Detalle |
| `GET /resumen` | lectura | Totales del período (ingresos, gastos, neto) |
| `GET /liquidacion?mes=AAAA-MM` | lectura | Liquidación mensual entre socios |
| `GET /categorias`, `GET /cuentas` | lectura | Catálogos |
| `POST /movimientos` | escritura | Alta (idempotente) |
| `PATCH /movimientos/:id` | escritura | Modificación parcial |
| `DELETE /movimientos/:id` | escritura | Baja (204) |
| `GET /openapi.json` | — | Especificación OpenAPI 3 |

Todas las rutas cuelgan de `/api/finanzas/v1`.

**Filtros del período.**
- `mes=AAAA-MM` toma el mes calendario completo, del día 1 al último, en hora de Tucumán.
- También se puede usar `desde=AAAA-MM-DD&hasta=AAAA-MM-DD`, con un máximo de 366 días.
- Otros filtros: `tipo` (ENTRADA/SALIDA), `estado` (REALIZADO/FUTURO), `proyecto`, `socio` (1–3) y `categoria`.
- `incluirClientes=true` suma los pagos de clientes, que se leen en vivo y no se duplican.

**Alta de un movimiento:**

```bash
curl -X POST "$APP_URL/api/finanzas/v1/movimientos" \
  -H "Authorization: Bearer kodra_fin_…" -H "Content-Type: application/json" \
  -d '{"tipo":"SALIDA","estado":"REALIZADO","fecha":"2026-12-10","monto":15000.50,
       "moneda":"ARS","descripcion":"Hosting","categoria":"hosting","socio":2,
       "idExterno":"planilla-fila-42"}'
```

- `monto` debe ser mayor que 0 y tener 2 decimales como máximo.
- `categoria` acepta la clave o el ID.
- La cuenta se indica con `cuenta` (ID o `caja`) o con `socio` (1–3), nunca los dos.
- Si se repite el `idExterno` (o el header `Idempotency-Key`), la API responde 200 con `Idempotent-Replayed: true` y no crea un duplicado.
- Los campos desconocidos se rechazan.

**Errores.** Siempre tienen la forma `{ "error": { "codigo", "mensaje", "detalles?" } }`, con los mensajes en español.

| Código | Cuándo |
|---|---|
| 400 | Validación |
| 401 | Key inválida |
| 403 | Falta permiso |
| 404 | No existe |
| 409 | Conflicto |
| 422 | Regla de negocio (por ejemplo, un mes ya liquidado) |
| 429 | Límite de tasa |
