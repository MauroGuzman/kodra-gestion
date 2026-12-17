"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxSocio, ejecutar, ErrorNegocio, lista, obj, zFecha, zImporte, zMoneda, zTexto, zTextoOpc, type EstadoAccion } from "@/lib/acciones";
import { anularCobro, anularPago, crearCobro, editarCobro, emitirRecibo, reabrirCobro, registrarPago } from "@/modules/cobros/servicio";
import { actualizarCotizacionAutomatica, cargarCotizacionManual } from "@/modules/cotizacion/servicio";
import { parseImporte } from "@/lib/dinero";

const TIPOS = ["DESARROLLO_INICIAL", "MENSUALIDAD", "FUNCIONALIDAD_EXTRA", "COSTOS_SERVICIOS", "RENOVACION", "OTRO"] as const;
const MEDIOS = ["TRANSFERENCIA", "EFECTIVO", "BILLETERA_VIRTUAL", "CRIPTO", "OTRO"] as const;

function refrescar() {
  revalidatePath("/cobros");
  revalidatePath("/");
  revalidatePath("/finanzas");
}

export async function accionCrearCobro(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z
      .object({ proyectoId: z.string().min(1, "Elegí un proyecto"), tipo: z.enum(TIPOS), descripcion: zTexto(250), monto: zImporte(), moneda: zMoneda, fechaVencimiento: zFecha })
      .parse(obj(fd));
    await crearCobro(d, c.actor);
    refrescar();
    return { mensaje: "Cobro creado." };
  });
}

export async function accionEditarCobro(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ id: z.string(), descripcion: zTexto(250), monto: zImporte(), fechaVencimiento: zFecha }).parse(obj(fd));
    await editarCobro(d.id, d, c.actor);
    refrescar();
    return { mensaje: "Cobro actualizado." };
  });
}

export async function accionAnularCobro(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await anularCobro(String(fd.get("id")), String(fd.get("motivo") ?? "").slice(0, 300), c.actor);
    refrescar();
  });
}

export async function accionReabrirCobro(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await reabrirCobro(String(fd.get("id")), c.actor);
    refrescar();
  });
}

/** Pago simple o múltiple: campos cobro=<id> repetidos y monto_<id>. */
export async function accionRegistrarPago(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ fecha: zFecha, medio: z.enum(MEDIOS), cuentaId: z.string().min(1, "Elegí dónde ingresó el dinero"), notas: zTextoOpc(1000) }).parse(obj(fd));
    const ids = lista(fd, "cobro");
    const campos: Record<string, string> = {};
    const items = ids.map((id) => {
      const raw = String(fd.get(`monto_${id}`) ?? "");
      const v = parseImporte(raw);
      if (!v || !v.gt(0)) campos[`monto_${id}`] = "Importe inválido";
      return { cobroId: id, monto: v ? v.toFixed(2) : "0" };
    });
    if (Object.keys(campos).length) throw new ErrorNegocio("Revisá los importes.", campos);
    const r = await registrarPago({ ...d, items }, c.actor);
    refrescar();
    return { mensaje: `Pago registrado. Comprobante N° ${r.documento.numero}.`, datos: { documentoId: r.documento.id } };
  });
}

export async function accionAnularPago(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await anularPago(String(fd.get("id")), String(fd.get("motivo") ?? "").slice(0, 300), c.actor);
    refrescar();
  });
}

export async function accionEmitirRecibo(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const doc = await emitirRecibo(lista(fd, "cobro"), c.actor);
    return { mensaje: `Recibo N° ${doc.numero} emitido.`, datos: { documentoId: doc.id } };
  });
}

export async function accionCotizacionAuto(_: EstadoAccion): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    try {
      const r = await actualizarCotizacionAutomatica(c.actor);
      refrescar();
      return { mensaje: r.omitida ? "Hoy ya hay una cotización cargada manualmente: no se reemplazó." : "Cotización actualizada." };
    } catch (e) {
      throw new ErrorNegocio(`No se pudo descargar la cotización (${(e as Error).message}). Cargala manualmente.`);
    }
  });
}

export async function accionCotizacionManual(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ fecha: zFecha, compra: zImporte(), venta: zImporte() }).parse(obj(fd));
    await cargarCotizacionManual(d.fecha, d.compra, d.venta, c.actor);
    refrescar();
    return { mensaje: "Cotización guardada." };
  });
}
