import { z, ZodError } from "zod";
import "@/lib/zodEs";
import { Prisma, type ApiKeyFinanzas } from "@prisma/client";
import { prisma } from "@/lib/db";
import { D, dec } from "@/lib/dinero";
import { aISO, esISODate, esPeriodo } from "@/lib/fechas";
import { ipCliente } from "@/lib/request";
import { ErrorNegocio } from "@/lib/acciones";
import type { Actor } from "@/lib/auditoria";
import { validarApiKey } from "@/modules/finanzas/apiKeys";
import { crearMovimiento, editarMovimiento, eliminarMovimiento, lineasFinanzas, type DatosMovimiento, type FiltrosFinanzas, type Linea } from "@/modules/finanzas/servicio";
import { calcularLiquidacion } from "@/modules/finanzas/liquidacion";
import { ErrorApi, limitar, manejar, ok, parsearRango } from "@/modules/integracion/api";
import { especificacionFinanzas } from "@/modules/integracion/openapi";

/**
 * API de finanzas — RF-API-04..10. Autenticación con API Key propia
 * (Authorization: Bearer kodra_fin_…). Los tokens de la API de clientes / SSO no sirven aquí.
 */
const LIMITE_POR_MINUTO = 120;
type Ctx = { key: ApiKeyFinanzas; actor: Actor; headers: Record<string, string> };

async function autenticar(req: Request, escritura: boolean): Promise<Ctx> {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(\S+)$/i.exec(h.trim());
  const secreto = m?.[1] ?? req.headers.get("x-api-key") ?? "";
  if (!secreto) throw new ErrorApi(401, "no_autenticado", "Falta la API Key (Authorization: Bearer kodra_fin_…).", undefined, { "WWW-Authenticate": 'Bearer realm="kodra-api-finanzas"' });
  const key = await validarApiKey(secreto);
  if (!key) throw new ErrorApi(401, "api_key_invalida", "API Key inválida o revocada.");
  const headers = await limitar(`finanzas:${key.id}`, LIMITE_POR_MINUTO);
  if (escritura && key.permiso !== "LECTURA_ESCRITURA") throw new ErrorApi(403, "permiso_insuficiente", "Esta API Key es de sólo lectura.", undefined, headers);
  return { key, headers, actor: { tipo: "API_FINANZAS", id: null, nombre: `API Key "${key.nombre}" (${key.prefijo})`, apiKeyId: key.id, ip: await ipCliente() } };
}

// ---- Serialización ------------------------------------------------------------
function lineaJson(l: Linea) {
  return {
    id: l.id,
    origen: l.origen,
    soloLectura: l.soloLectura,
    tipo: l.tipo,
    estado: l.estado,
    fecha: l.fecha,
    descripcion: l.descripcion,
    monto: l.monto.toFixed(2),
    moneda: l.moneda,
    cotizacion: l.cotizacion?.toFixed(4) ?? null,
    montoLocal: l.montoLocal.toFixed(2),
    categoria: l.categoria ? { id: l.categoria.id, nombre: l.categoria.nombre } : null,
    proyecto: l.proyecto,
    cuenta: l.cuenta ? { id: l.cuenta.id, nombre: l.cuenta.nombre } : null,
    medio: l.medio,
    centroCosto: l.centroCosto,
    notas: l.notas ?? null,
  };
}

async function movimientoJson(id: string) {
  const m = await prisma.movimientoFinanciero.findUnique({ where: { id }, include: { categoria: true, cuenta: true, proyecto: { select: { id: true, nombre: true } } } });
  if (!m) throw new ErrorApi(404, "movimiento_no_encontrado", "El movimiento no existe.");
  return {
    id: m.id,
    tipo: m.tipo,
    estado: m.estado,
    fecha: aISO(m.fecha),
    monto: m.monto.toFixed(2),
    moneda: m.moneda,
    cotizacion: m.cotizacion?.toFixed(4) ?? null,
    montoLocal: m.montoLocal?.toFixed(2) ?? null,
    descripcion: m.descripcion,
    categoria: { id: m.categoria.id, clave: m.categoria.clave, nombre: m.categoria.nombre },
    cuenta: { id: m.cuenta.id, nombre: m.cuenta.nombre },
    proyecto: m.proyecto,
    medio: m.medio,
    centroCosto: m.centroCosto,
    notas: m.notas,
    idExterno: m.idExterno,
    creadoAt: m.createdAt.toISOString(),
    actualizadoAt: m.updatedAt.toISOString(),
  };
}

// ---- Filtros (RF-API-07) ---------------------------------------------------------
async function socioId(v: string | null) {
  if (!v) return undefined;
  const s = /^[123]$/.test(v) ? await prisma.socio.findUnique({ where: { numero: Number(v) } }) : await prisma.socio.findUnique({ where: { id: v } });
  if (!s) throw new ErrorApi(400, "socio_invalido", "'socio' debe ser 1, 2, 3 o el ID del socio.");
  return s.id;
}

async function categoriaId(v: string | null | undefined) {
  if (!v) return undefined;
  const c = await prisma.categoriaFinanciera.findFirst({ where: { OR: [{ id: v }, { clave: v.toUpperCase() }] } });
  if (!c) throw new ErrorApi(400, "categoria_invalida", `Categoría inexistente: ${v}. Consultá GET /categorias.`);
  return c.id;
}

async function filtros(sp: URLSearchParams, rangoRequerido: boolean): Promise<FiltrosFinanzas> {
  const r = parsearRango(sp, { requerido: rangoRequerido });
  const tipo = sp.get("tipo");
  if (tipo && !["ENTRADA", "SALIDA"].includes(tipo)) throw new ErrorApi(400, "tipo_invalido", "'tipo' admite ENTRADA o SALIDA.");
  const estado = sp.get("estado");
  if (estado && !["REALIZADO", "FUTURO", "ATRASADO"].includes(estado)) throw new ErrorApi(400, "estado_invalido", "'estado' admite REALIZADO, FUTURO o ATRASADO.");
  const proyecto = sp.get("proyecto") || undefined;
  if (proyecto && !(await prisma.proyecto.count({ where: { id: proyecto } }))) throw new ErrorApi(400, "proyecto_invalido", "El proyecto no existe.");
  return {
    periodo: r.periodo ?? null,
    desde: r.periodo ? undefined : r.desde,
    hasta: r.periodo ? undefined : r.hasta,
    tipo: (tipo as FiltrosFinanzas["tipo"]) ?? undefined,
    estado: (estado as FiltrosFinanzas["estado"]) ?? undefined,
    proyectoId: proyecto,
    socioId: await socioId(sp.get("socio")),
    categoriaId: await categoriaId(sp.get("categoria")),
  };
}

// ---- Entrada de movimientos (RF-API-08/09) -------------------------------------------
const zMonto = z.union([z.number(), z.string()]).transform((v, ctx) => {
  const s = String(v).trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) {
    ctx.addIssue({ code: "custom", message: "Monto inválido: usá punto decimal y hasta 2 decimales (ej. 1234.56)." });
    return z.NEVER;
  }
  if (!new D(s).gt(0)) {
    ctx.addIssue({ code: "custom", message: "El monto debe ser mayor a cero (no se admiten montos negativos)." });
    return z.NEVER;
  }
  if (new D(s).gt("999999999999")) {
    ctx.addIssue({ code: "custom", message: "Monto demasiado grande." });
    return z.NEVER;
  }
  return s;
});
const zFechaApi = z.string().refine(esISODate, "Fecha inválida: usá AAAA-MM-DD.");

const zEntrada = z
  .object({
    tipo: z.enum(["ENTRADA", "SALIDA"]),
    estado: z.enum(["REALIZADO", "FUTURO"]),
    fecha: zFechaApi,
    monto: zMonto,
    moneda: z.enum(["ARS", "USD"]),
    descripcion: z.string().trim().min(1, "Obligatorio").max(300),
    categoria: z.string().min(1, "Indicá la categoría (clave o ID)"),
    cuenta: z.string().min(1).optional(),
    socio: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal("1"), z.literal("2"), z.literal("3")]).optional(),
    proyectoId: z.string().max(40).nullable().optional(),
    medio: z.enum(["TRANSFERENCIA", "EFECTIVO", "BILLETERA_VIRTUAL", "CRIPTO", "OTRO"]).nullable().optional(),
    centroCosto: z.string().max(120).nullable().optional(),
    notas: z.string().max(2000).nullable().optional(),
    idExterno: z.string().trim().min(1).max(120).nullable().optional(),
  })
  .strict();

async function resolverCuenta(cuenta?: string, socio?: number | string): Promise<string> {
  if (cuenta && socio) throw new ErrorApi(400, "parametros_incompatibles", "Indicá 'cuenta' o 'socio', no ambos.");
  if (socio) {
    const c = await prisma.cuenta.findFirst({ where: { tipo: "SOCIO", activa: true, socio: { numero: Number(socio) } } });
    if (!c) throw new ErrorApi(400, "socio_invalido", `No hay cuenta activa para el socio ${socio}.`);
    return c.id;
  }
  if (!cuenta || cuenta.toLowerCase() === "caja") {
    const c = await prisma.cuenta.findFirst({ where: { tipo: "CAJA_COMUN", activa: true } });
    if (!c) throw new ErrorApi(500, "sin_caja", "No hay Caja Común configurada.");
    return c.id;
  }
  const c = await prisma.cuenta.findUnique({ where: { id: cuenta } });
  if (!c) throw new ErrorApi(400, "cuenta_invalida", "La cuenta no existe. Consultá GET /cuentas.");
  return c.id;
}

async function datosDesde(body: z.infer<typeof zEntrada>): Promise<DatosMovimiento> {
  return {
    tipo: body.tipo,
    estado: body.estado,
    fecha: body.fecha,
    monto: body.monto,
    moneda: body.moneda,
    descripcion: body.descripcion,
    categoriaId: (await categoriaId(body.categoria))!,
    cuentaId: await resolverCuenta(body.cuenta, body.socio),
    proyectoId: body.proyectoId ?? null,
    medio: body.medio ?? null,
    centroCosto: body.centroCosto ?? null,
    notas: body.notas ?? null,
    idExterno: body.idExterno ?? null,
  };
}

async function leerJson(req: Request) {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) throw new ErrorApi(415, "tipo_contenido", "Enviá el cuerpo como application/json.");
  try {
    return await req.json();
  } catch {
    throw new ErrorApi(400, "json_invalido", "El cuerpo no es un JSON válido.");
  }
}

function traducir(e: unknown): never {
  if (e instanceof ZodError) throw new ErrorApi(400, "validacion", "Datos inválidos.", e.issues.map((i) => ({ campo: i.path.join(".") || "(cuerpo)", mensaje: i.message })));
  if (e instanceof ErrorNegocio) throw new ErrorApi(422, "regla_de_negocio", e.message, e.campos);
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new ErrorApi(409, "duplicado", "Ya existe un movimiento con ese idExterno.");
  throw e;
}

// ---- Handlers -------------------------------------------------------------------
type P = { params: Promise<{ ruta?: string[] }> };

export async function GET(req: Request, { params }: P) {
  return manejar(async () => {
    const ruta = (await params).ruta ?? [];
    if (ruta[0] === "openapi.json") return ok(especificacionFinanzas());
    const c = await autenticar(req, false);
    const sp = new URL(req.url).searchParams;
    switch (ruta[0]) {
      case undefined:
        return ok({ api: "Kodra · API de finanzas", version: "1", permiso: c.key.permiso, documentacion: "/api/finanzas/v1/openapi.json" }, 200, c.headers);
      case "movimientos": {
        if (ruta[1]) return ok(await movimientoJson(ruta[1]), 200, c.headers);
        const f = await filtros(sp, true);
        const lineas = await lineasFinanzas(f);
        const incluirCobros = sp.get("incluirClientes") !== "false";
        const datos = lineas.filter((l) => (incluirCobros || l.origen === "MOVIMIENTO") && (!f.estado || l.estado === f.estado)).map(lineaJson);
        return ok({ filtros: { ...f, socioId: f.socioId ?? null }, cantidad: datos.length, datos }, 200, c.headers);
      }
      case "resumen": {
        const f = await filtros(sp, true);
        const lineas = await lineasFinanzas({ ...f, estado: undefined });
        const cero = () => new D(0);
        const porCategoria = new Map<string, { nombre: string; total: InstanceType<typeof D> }>();
        const porProyecto = new Map<string, { nombre: string; ingresos: InstanceType<typeof D>; gastos: InstanceType<typeof D> }>();
        const porCuenta = new Map<string, { nombre: string; ingresos: InstanceType<typeof D>; gastos: InstanceType<typeof D> }>();
        let ingresos = cero(), gastos = cero(), entradasFuturas = cero(), salidasFuturas = cero();
        for (const l of lineas) {
          if (l.estado !== "REALIZADO") {
            if (l.tipo === "ENTRADA") entradasFuturas = entradasFuturas.add(l.montoLocal);
            else salidasFuturas = salidasFuturas.add(l.montoLocal);
            continue;
          }
          if (l.tipo === "ENTRADA") ingresos = ingresos.add(l.montoLocal);
          else gastos = gastos.add(l.montoLocal);
          if (l.tipo === "SALIDA" && l.categoria) {
            const x = porCategoria.get(l.categoria.id) ?? { nombre: l.categoria.nombre, total: cero() };
            x.total = x.total.add(l.montoLocal);
            porCategoria.set(l.categoria.id, x);
          }
          if (l.proyecto) {
            const x = porProyecto.get(l.proyecto.id) ?? { nombre: l.proyecto.nombre, ingresos: cero(), gastos: cero() };
            if (l.tipo === "ENTRADA") x.ingresos = x.ingresos.add(l.montoLocal);
            else x.gastos = x.gastos.add(l.montoLocal);
            porProyecto.set(l.proyecto.id, x);
          }
          if (l.cuenta) {
            const x = porCuenta.get(l.cuenta.id) ?? { nombre: l.cuenta.nombre, ingresos: cero(), gastos: cero() };
            if (l.tipo === "ENTRADA") x.ingresos = x.ingresos.add(l.montoLocal);
            else x.gastos = x.gastos.add(l.montoLocal);
            porCuenta.set(l.cuenta.id, x);
          }
        }
        const neto = ingresos.sub(gastos);
        return ok(
          {
            filtros: { periodo: f.periodo, desde: f.desde ?? null, hasta: f.hasta ?? null },
            monedaLocal: "ARS",
            ingresos: ingresos.toFixed(2),
            gastos: gastos.toFixed(2),
            neto: neto.toFixed(2),
            entradasFuturas: entradasFuturas.toFixed(2),
            salidasFuturas: salidasFuturas.toFixed(2),
            netoProyectado: neto.add(entradasFuturas).sub(salidasFuturas).toFixed(2),
            porCategoria: [...porCategoria].map(([id, x]) => ({ id, nombre: x.nombre, total: x.total.toFixed(2) })),
            porProyecto: [...porProyecto].map(([id, x]) => ({ id, nombre: x.nombre, ingresos: x.ingresos.toFixed(2), gastos: x.gastos.toFixed(2), neto: x.ingresos.sub(x.gastos).toFixed(2) })),
            porCuenta: [...porCuenta].map(([id, x]) => ({ id, nombre: x.nombre, ingresos: x.ingresos.toFixed(2), gastos: x.gastos.toFixed(2) })),
          },
          200,
          c.headers
        );
      }
      case "liquidacion": {
        const mes = sp.get("mes");
        if (!esPeriodo(mes)) throw new ErrorApi(400, "mes_invalido", "Indicá 'mes' con formato AAAA-MM.");
        const l = await calcularLiquidacion(mes);
        return ok(
          {
            mes,
            cerrada: l.cerrada,
            ingresos: l.ingresos.toFixed(2),
            gastos: l.gastos.toFixed(2),
            netoDistribuible: l.neto.toFixed(2),
            cajaComun: { entradas: l.caja.entradas.toFixed(2), salidas: l.caja.salidas.toFixed(2), retiros: l.caja.retiros.toFixed(2), saldo: l.caja.saldo.toFixed(2) },
            socios: l.filas.map((f) => ({
              numero: f.numero,
              nombre: f.nombre,
              porcentaje: dec(f.porcentaje).toFixed(4),
              participacion: f.participacion.toFixed(2),
              reintegros: f.reintegros.toFixed(2),
              cobradoEnPoder: f.enPoder.toFixed(2),
              retiros: f.retiros.toFixed(2),
              transferenciasEnviadas: f.transfEnviadas.toFixed(2),
              transferenciasRecibidas: f.transfRecibidas.toFixed(2),
              saldo: f.saldo.toFixed(2),
            })),
            diferenciaRedondeo: l.diferenciaRedondeo.toFixed(2),
          },
          200,
          c.headers
        );
      }
      case "categorias":
        return ok({ datos: await prisma.categoriaFinanciera.findMany({ where: { activa: true }, select: { id: true, clave: true, nombre: true }, orderBy: { nombre: "asc" } }) }, 200, c.headers);
      case "cuentas":
        return ok({ datos: (await prisma.cuenta.findMany({ where: { activa: true }, include: { socio: { select: { numero: true } } }, orderBy: { nombre: "asc" } })).map((x) => ({ id: x.id, nombre: x.nombre, tipo: x.tipo, socio: x.socio?.numero ?? null })) }, 200, c.headers);
      default:
        throw new ErrorApi(404, "recurso_inexistente", "Recursos: movimientos, resumen, liquidacion, categorias, cuentas, openapi.json.");
    }
  });
}

export async function POST(req: Request, { params }: P) {
  return manejar(async () => {
    const ruta = (await params).ruta ?? [];
    if (ruta.length !== 1 || ruta[0] !== "movimientos") throw new ErrorApi(404, "recurso_inexistente", "Sólo se admite POST /movimientos.");
    const c = await autenticar(req, true);
    const raw = await leerJson(req);
    const claveHeader = req.headers.get("idempotency-key");
    try {
      const body = zEntrada.parse(raw);
      if (claveHeader && body.idExterno && claveHeader !== body.idExterno) throw new ErrorApi(400, "idempotencia_inconsistente", "'Idempotency-Key' e 'idExterno' no coinciden.");
      const d = await datosDesde({ ...body, idExterno: body.idExterno ?? claveHeader ?? null });
      const r = await crearMovimiento(d, c.actor, { apiKeyId: c.key.id });
      const datos = await movimientoJson(r.movimiento.id);
      return ok({ duplicado: r.duplicado, datos }, r.duplicado ? 200 : 201, { ...c.headers, ...(r.duplicado ? { "Idempotent-Replayed": "true" } : {}), Location: `/api/finanzas/v1/movimientos/${r.movimiento.id}` });
    } catch (e) {
      traducir(e);
    }
  });
}

export async function PATCH(req: Request, { params }: P) {
  return manejar(async () => {
    const ruta = (await params).ruta ?? [];
    if (ruta.length !== 2 || ruta[0] !== "movimientos") throw new ErrorApi(404, "recurso_inexistente", "Usá PATCH /movimientos/{id}.");
    const c = await autenticar(req, true);
    const raw = await leerJson(req);
    const actual = await prisma.movimientoFinanciero.findUnique({ where: { id: ruta[1] }, include: { categoria: true } });
    if (!actual) throw new ErrorApi(404, "movimiento_no_encontrado", "El movimiento no existe.");
    try {
      const parcial = zEntrada.partial().parse(raw);
      const base = {
        tipo: actual.tipo,
        estado: actual.estado,
        fecha: aISO(actual.fecha)!,
        monto: actual.monto.toFixed(2),
        moneda: actual.moneda,
        descripcion: actual.descripcion,
        categoria: actual.categoria.id,
        cuenta: parcial.socio ? undefined : actual.cuentaId,
        proyectoId: actual.proyectoId,
        medio: actual.medio,
        centroCosto: actual.centroCosto,
        notas: actual.notas,
        idExterno: actual.idExterno,
      };
      const merged = zEntrada.parse({ ...base, ...Object.fromEntries(Object.entries(parcial).filter(([, v]) => v !== undefined)) });
      if (merged.idExterno !== actual.idExterno && actual.idExterno) throw new ErrorApi(400, "id_externo_inmutable", "El 'idExterno' no puede modificarse.");
      await editarMovimiento(actual.id, await datosDesde(merged), c.actor);
      return ok({ datos: await movimientoJson(actual.id) }, 200, c.headers);
    } catch (e) {
      traducir(e);
    }
  });
}

export async function DELETE(req: Request, { params }: P) {
  return manejar(async () => {
    const ruta = (await params).ruta ?? [];
    if (ruta.length !== 2 || ruta[0] !== "movimientos") throw new ErrorApi(404, "recurso_inexistente", "Usá DELETE /movimientos/{id}.");
    const c = await autenticar(req, true);
    if (!(await prisma.movimientoFinanciero.count({ where: { id: ruta[1] } }))) throw new ErrorApi(404, "movimiento_no_encontrado", "El movimiento no existe (los pagos de clientes se gestionan desde Cobros).");
    try {
      await eliminarMovimiento(ruta[1], c.actor);
      return new Response(null, { status: 204, headers: c.headers });
    } catch (e) {
      traducir(e);
    }
  });
}

