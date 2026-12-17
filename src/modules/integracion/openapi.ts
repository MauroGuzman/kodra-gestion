/** Especificaciones OpenAPI 3.0 exportables (RF-API-10). */
import { env } from "@/lib/env";

const error = {
  type: "object",
  properties: { error: { type: "object", properties: { codigo: { type: "string" }, mensaje: { type: "string" }, detalles: {} }, required: ["codigo", "mensaje"] } },
};
const respuestasError = (codigos: number[]) =>
  Object.fromEntries(
    codigos.map((c) => [
      String(c),
      {
        description: { 400: "Parámetros inválidos", 401: "No autenticado", 403: "Permiso insuficiente", 404: "No encontrado", 405: "Método no permitido", 409: "Conflicto", 415: "Tipo de contenido no admitido", 422: "Regla de negocio", 429: "Límite de solicitudes excedido" }[c] ?? "Error",
        content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
      },
    ])
  );
const q = (name: string, description: string, schema: Record<string, unknown> = { type: "string" }, required = false) => ({ name, in: "query", required, description, schema });

export function especificacionClientes() {
  const rango = [q("desde", "Fecha desde (AAAA-MM-DD)", { type: "string", format: "date" }), q("hasta", "Fecha hasta (AAAA-MM-DD)", { type: "string", format: "date" })];
  const proyecto = q("proyecto", "Limitar a un proyecto del cliente");
  const op = (summary: string, params: unknown[] = []) => ({
    get: { summary, security: [{ tokenProyecto: [] }], parameters: params, responses: { 200: { description: "OK", content: { "application/json": { schema: { type: "object" } } } }, ...respuestasError([400, 401, 403, 404, 429]) } },
  });
  return {
    openapi: "3.0.3",
    info: {
      title: "Kodra · API de clientes",
      version: "1.0.0",
      description:
        "API de sólo lectura con la información del cliente titular del proyecto. Autenticación: JWT HS256 firmado por el servidor del cliente con la clave secreta del proyecto. Claims: iss = ID del proyecto, aud = \"kodra-api-clientes\", role = \"admin\", iat y exp (vigencia máxima 10 minutos). Límite: 60 solicitudes por minuto por proyecto.",
    },
    servers: [{ url: `${env.appUrl}/api/clientes/v1` }],
    components: { securitySchemes: { tokenProyecto: { type: "http", scheme: "bearer", bearerFormat: "JWT" } }, schemas: { Error: error } },
    paths: {
      "/resumen": op("Resumen de cuenta: saldo, vencido, próximo vencimiento y planes", [proyecto]),
      "/proyectos": op("Proyectos del cliente con estado y avance", [proyecto]),
      "/cobros": op("Cobros del cliente", [q("estado", "todos | pendientes", { type: "string", enum: ["todos", "pendientes"] }), proyecto, ...rango]),
      "/pagos": op("Historial de pagos recibidos", [proyecto, ...rango]),
      "/planes": op("Planes de mantenimiento activos", [proyecto]),
      "/presupuestos": op("Pedidos de cambio y presupuestos", [proyecto]),
    },
  };
}

export function especificacionFinanzas() {
  const rango = [
    q("mes", "Mes calendario AAAA-MM (del día 1 al último día)", { type: "string", pattern: "^\\d{4}-(0[1-9]|1[0-2])$" }),
    q("desde", "Inicio del rango (AAAA-MM-DD). Máximo 366 días junto con 'hasta'", { type: "string", format: "date" }),
    q("hasta", "Fin del rango (AAAA-MM-DD)", { type: "string", format: "date" }),
  ];
  const filtros = [
    q("tipo", "ENTRADA | SALIDA", { type: "string", enum: ["ENTRADA", "SALIDA"] }),
    q("estado", "REALIZADO | FUTURO | ATRASADO (futuro con fecha vencida)", { type: "string", enum: ["REALIZADO", "FUTURO", "ATRASADO"] }),
    q("proyecto", "ID de proyecto"),
    q("socio", "Número de socio (1, 2, 3) o su ID: movimientos de sus cuentas"),
    q("categoria", "Clave (SERVIDORES, IA, DOMINIOS, IMPUESTOS, HONORARIOS, OTROS) o ID"),
  ];
  const movimientoEntrada = {
    type: "object",
    required: ["tipo", "estado", "fecha", "monto", "moneda", "descripcion", "categoria"],
    additionalProperties: false,
    properties: {
      tipo: { type: "string", enum: ["ENTRADA", "SALIDA"] },
      estado: { type: "string", enum: ["REALIZADO", "FUTURO"] },
      fecha: { type: "string", format: "date", example: "2026-03-15" },
      monto: { oneOf: [{ type: "string", example: "1234.56" }, { type: "number" }], description: "Mayor a cero, hasta 2 decimales, punto decimal." },
      moneda: { type: "string", enum: ["ARS", "USD"] },
      descripcion: { type: "string", maxLength: 300 },
      categoria: { type: "string", description: "Clave o ID de categoría (GET /categorias)" },
      cuenta: { type: "string", description: "ID de cuenta (GET /cuentas) o 'caja'. Por defecto Caja Común." },
      socio: { type: "integer", enum: [1, 2, 3], description: "Alternativa a 'cuenta': cuenta del socio que pagó o recibió." },
      proyectoId: { type: "string", nullable: true },
      medio: { type: "string", enum: ["TRANSFERENCIA", "EFECTIVO", "BILLETERA_VIRTUAL", "CRIPTO", "OTRO"], nullable: true },
      centroCosto: { type: "string", nullable: true },
      notas: { type: "string", nullable: true },
      idExterno: { type: "string", maxLength: 120, nullable: true, description: "Clave de idempotencia: reintentos con el mismo valor devuelven el movimiento existente (200, Idempotent-Replayed: true)." },
    },
  };
  const okJson = (description = "OK") => ({ description, content: { "application/json": { schema: { type: "object" } } } });
  return {
    openapi: "3.0.3",
    info: {
      title: "Kodra · API de finanzas",
      version: "1.0.0",
      description:
        "Movimientos, resúmenes y liquidación mensual de Kodra. Autenticación con API Key (Authorization: Bearer kodra_fin_…) creada por un socio; el permiso puede ser de lectura o de lectura y escritura. Montos locales en ARS; los USD realizados se valúan a la cotización del día de pago. Límite: 120 solicitudes por minuto por API Key.",
    },
    servers: [{ url: `${env.appUrl}/api/finanzas/v1` }],
    components: { securitySchemes: { apiKey: { type: "http", scheme: "bearer", bearerFormat: "kodra_fin_…" } }, schemas: { Error: error, MovimientoEntrada: movimientoEntrada } },
    security: [{ apiKey: [] }],
    paths: {
      "/resumen": { get: { summary: "Resumen del mes o del período: totales por categoría, proyecto y cuenta/socio", parameters: rango, responses: { 200: okJson(), ...respuestasError([400, 401, 429]) } } },
      "/movimientos": {
        get: { summary: "Listado de movimientos (incluye pagos de clientes y cobros pendientes como sólo lectura)", parameters: [...rango, ...filtros, q("incluirClientes", "false para omitir pagos/cobros de clientes", { type: "boolean" })], responses: { 200: okJson(), ...respuestasError([400, 401, 429]) } },
        post: {
          summary: "Alta de movimiento (idempotente con idExterno o encabezado Idempotency-Key)",
          parameters: [{ name: "Idempotency-Key", in: "header", required: false, schema: { type: "string" } }],
          requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/MovimientoEntrada" } } } },
          responses: { 201: okJson("Creado"), 200: okJson("Ya existía (reintento idempotente)"), ...respuestasError([400, 401, 403, 409, 415, 422, 429]) },
        },
      },
      "/movimientos/{id}": {
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        get: { summary: "Detalle de un movimiento", responses: { 200: okJson(), ...respuestasError([401, 404, 429]) } },
        patch: { summary: "Edición parcial", requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/MovimientoEntrada" } } } }, responses: { 200: okJson(), ...respuestasError([400, 401, 403, 404, 415, 422, 429]) } },
        delete: { summary: "Baja (bloqueada si el mes está liquidado y cerrado)", responses: { 204: { description: "Eliminado" }, ...respuestasError([401, 403, 404, 422, 429]) } },
      },
      "/liquidacion": { get: { summary: "Liquidación mensual entre los 3 socios", parameters: [q("mes", "AAAA-MM", { type: "string" }, true)], responses: { 200: okJson(), ...respuestasError([400, 401, 429]) } } },
      "/categorias": { get: { summary: "Categorías de gasto", responses: { 200: okJson() } } },
      "/cuentas": { get: { summary: "Cuentas (Caja Común y socios)", responses: { 200: okJson() } } },
    },
  };
}
