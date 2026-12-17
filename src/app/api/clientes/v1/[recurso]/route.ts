import { prisma } from "@/lib/db";
import { esISODate } from "@/lib/fechas";
import { AUD_API, ErrorToken, verificarToken } from "@/modules/integracion/tokens";
import { ErrorApi, limitar, manejar, ok } from "@/modules/integracion/api";
import { cobrosCliente, pagosCliente, planesCliente, presupuestosCliente, proyectosCliente, resumenCuenta } from "@/modules/portal/consultas";
import { especificacionClientes } from "@/modules/integracion/openapi";

/**
 * API de clientes (sólo lectura) — RF-API-01/02/03/10.
 * Autenticación: Authorization: Bearer <JWT HS256 firmado con la clave del proyecto>,
 * aud "kodra-api-clientes", vigencia ≤ 10 min, role admin. Devuelve datos del cliente
 * titular del proyecto. Un pase SSO no sirve aquí (audiencia distinta) y una API Key de
 * finanzas tampoco (esquema distinto).
 */
const LIMITE_POR_MINUTO = 60;

async function autenticar(req: Request) {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  if (!m) throw new ErrorApi(401, "no_autenticado", "Falta el encabezado Authorization: Bearer <token>.", undefined, { "WWW-Authenticate": 'Bearer realm="kodra-api-clientes"' });
  if (m[1].startsWith("kodra_fin_")) throw new ErrorApi(401, "credencial_incorrecta", "Las API Keys de finanzas no son válidas en la API de clientes.");
  try {
    const r = await verificarToken(m[1], AUD_API);
    const headers = await limitar(`clientes:${r.proyecto.id}`, LIMITE_POR_MINUTO);
    await prisma.proyecto.updateMany({ where: { id: r.proyecto.id, OR: [{ apiClientesUltimoUso: null }, { apiClientesUltimoUso: { lt: new Date(Date.now() - 60_000) } }] }, data: { apiClientesUltimoUso: new Date() } });
    return { ...r, headers };
  } catch (e) {
    if (e instanceof ErrorToken) throw new ErrorApi(e.status, `token_${e.codigo}`, e.message);
    throw e;
  }
}

function fechaOpc(sp: URLSearchParams, k: string) {
  const v = sp.get(k);
  if (v === null || v === "") return undefined;
  if (!esISODate(v)) throw new ErrorApi(400, "fecha_invalida", `'${k}' debe tener formato AAAA-MM-DD.`);
  return v;
}

export async function GET(req: Request, { params }: { params: Promise<{ recurso: string }> }) {
  return manejar(async () => {
    const { recurso } = await params;
    if (recurso === "openapi.json") return ok(especificacionClientes());
    const { proyecto, headers } = await autenticar(req);
    const cid = proyecto.clienteId;
    const sp = new URL(req.url).searchParams;
    const proyectoId = sp.get("proyecto") || undefined;
    if (proyectoId && !(await prisma.proyecto.count({ where: { id: proyectoId, clienteId: cid } }))) throw new ErrorApi(404, "proyecto_no_encontrado", "El proyecto no pertenece al cliente.");
    const desde = fechaOpc(sp, "desde");
    const hasta = fechaOpc(sp, "hasta");
    if (desde && hasta && hasta < desde) throw new ErrorApi(400, "rango_invertido", "'hasta' no puede ser anterior a 'desde'.");
    const cliente = await prisma.cliente.findUniqueOrThrow({ where: { id: cid }, select: { id: true, nombre: true } });
    switch (recurso) {
      case "resumen":
        return ok({ cliente, proyectoOrigen: { id: proyecto.id, nombre: proyecto.nombre }, ...(await resumenCuenta(cid, proyectoId)) }, 200, headers);
      case "proyectos":
        return ok({ cliente, datos: await proyectosCliente(cid, proyectoId) }, 200, headers);
      case "cobros": {
        const estado = sp.get("estado") ?? "todos";
        if (!["todos", "pendientes"].includes(estado)) throw new ErrorApi(400, "estado_invalido", "'estado' admite: todos | pendientes.");
        return ok({ cliente, datos: await cobrosCliente(cid, { soloPendientes: estado === "pendientes", proyectoId, desde, hasta }) }, 200, headers);
      }
      case "pagos":
        return ok({ cliente, datos: await pagosCliente(cid, { proyectoId, desde, hasta }) }, 200, headers);
      case "planes":
        return ok({ cliente, datos: await planesCliente(cid, proyectoId) }, 200, headers);
      case "presupuestos":
        return ok({ cliente, datos: await presupuestosCliente(cid, proyectoId) }, 200, headers);
      default:
        throw new ErrorApi(404, "recurso_inexistente", "Recursos disponibles: resumen, proyectos, cobros, pagos, planes, presupuestos, openapi.json.");
    }
  });
}

const soloLectura = () => manejar(async () => {
  throw new ErrorApi(405, "metodo_no_permitido", "La API de clientes es de sólo lectura.");
});
export const POST = soloLectura;
export const PUT = soloLectura;
export const PATCH = soloLectura;
export const DELETE = soloLectura;
