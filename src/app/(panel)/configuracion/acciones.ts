"use server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { ctxSocio, ejecutar, ErrorNegocio, obj, zBool, zEmail, zEntero, zTexto, zTextoOpc, type EstadoAccion } from "@/lib/acciones";
import { actualizarSocios } from "@/modules/sociedad/config";
import { auditar } from "@/lib/auditoria";
import { setConfig } from "@/lib/config";
import { tokenAleatorio } from "@/lib/cripto";
import { invalidarSesionesDe } from "@/lib/auth/sesion";

export async function guardarSocios(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const ids = fd.getAll("socioId").map(String);
    const datos = ids.map((id) => ({
      id,
      nombre: zTexto(80).parse(fd.get(`nombre_${id}`)),
      porcentaje: z
        .string()
        .transform((s) => s.replace(",", "."))
        .refine((s) => /^\d{1,3}(\.\d{1,4})?$/.test(s), "Porcentaje inválido")
        .parse(String(fd.get(`porcentaje_${id}`) ?? "")),
      color: /^#[0-9a-f]{6}$/i.test(String(fd.get(`color_${id}`))) ? String(fd.get(`color_${id}`)) : "#10B981",
    }));
    await actualizarSocios(datos, c.actor);
    revalidatePath("/configuracion");
    return { mensaje: "Esquema societario actualizado." };
  });
}

export async function guardarCuenta(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ id: z.string(), detalle: zTextoOpc(200), activa: zBool }).parse(obj(fd));
    const cuenta = await prisma.cuenta.update({ where: { id: d.id }, data: { detalle: d.detalle ?? null, activa: d.activa } });
    await auditar(c.actor, "cuenta.editar", "Cuenta", cuenta.id, { detalle: d.detalle, activa: d.activa });
    return { mensaje: "Cuenta actualizada." };
  });
}

// ---- Usuarios internos (socios y colaboradores) --------------------------------
function passTemporal() {
  return `Kd-${tokenAleatorio(9)}7`;
}

export async function crearUsuarioInterno(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ nombre: zTexto(100), email: zEmail, rol: z.enum(["COLABORADOR", "SOCIO"]) }).parse(obj(fd));
    if (d.rol === "SOCIO") {
      const n = await prisma.socio.count();
      const sinUsuario = await prisma.socio.findFirst({ where: { userId: null }, orderBy: { numero: "asc" } });
      if (n >= 3 && !sinUsuario) throw new ErrorNegocio("Kodra tiene 3 socios: para sumar un socio primero desvinculá el usuario de un socio existente.");
    }
    if (await prisma.user.findUnique({ where: { email: d.email } })) throw new ErrorNegocio("Ya existe un usuario con ese email.", { email: "En uso" });
    const temporal = passTemporal();
    const u = await prisma.user.create({ data: { nombre: d.nombre, email: d.email, rol: d.rol, passwordHash: await bcrypt.hash(temporal, 12), color: d.rol === "SOCIO" ? "#10B981" : "#A78BFA" } });
    if (d.rol === "SOCIO") {
      const libre = await prisma.socio.findFirst({ where: { userId: null }, orderBy: { numero: "asc" } });
      if (libre) await prisma.socio.update({ where: { id: libre.id }, data: { userId: u.id } });
    }
    await auditar(c.actor, "usuario.crear", "User", u.id, { email: u.email, rol: u.rol });
    revalidatePath("/configuracion/usuarios");
    return { mensaje: "Usuario creado. Compartí la contraseña temporal por un canal seguro: se mostrará una sola vez y deberá cambiarla al ingresar.", datos: { temporal, mantenerAbierto: true } };
  });
}

export async function accionUsuarioInterno(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const id = String(fd.get("id"));
    const op = String(fd.get("op"));
    const u = await prisma.user.findUniqueOrThrow({ where: { id } });
    if (u.rol === "CLIENTE") throw new ErrorNegocio("Los usuarios del portal se gestionan desde la ficha del cliente.");
    if (id === c.s.usuario.id && op !== "reset") throw new ErrorNegocio("No podés desactivar tu propio usuario.");
    if (op === "desactivar") {
      if (u.rol === "SOCIO" && (await prisma.user.count({ where: { rol: "SOCIO", activo: true } })) <= 1) throw new ErrorNegocio("Debe quedar al menos un socio activo.");
      await prisma.user.update({ where: { id }, data: { activo: false } });
      await invalidarSesionesDe(id);
    } else if (op === "reactivar") {
      await prisma.user.update({ where: { id }, data: { activo: true, intentosFallidos: 0, bloqueadoHasta: null } });
    } else if (op === "desbloquear") {
      await prisma.user.update({ where: { id }, data: { intentosFallidos: 0, bloqueadoHasta: null } });
    } else if (op === "quitar2fa") {
      await prisma.user.update({ where: { id }, data: { totpHabilitado: false, totpSecretEnc: null } });
      await invalidarSesionesDe(id);
    } else if (op === "reset") {
      const temporal = passTemporal();
      await prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(temporal, 12), passwordCambiadaAt: null, intentosFallidos: 0, bloqueadoHasta: null } });
      await invalidarSesionesDe(id);
      await auditar(c.actor, "usuario.reset_password", "User", id);
      return { mensaje: "Contraseña temporal generada (se muestra una sola vez).", datos: { temporal } };
    } else throw new ErrorNegocio("Operación inválida.");
    await auditar(c.actor, `usuario.${op}`, "User", id, { email: u.email });
    revalidatePath("/configuracion/usuarios");
  });
}

// ---- Parámetros generales ------------------------------------------------------
export async function guardarParametros(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const o = obj(fd);
    const d = z
      .object({
        casa: z.enum(["oficial", "blue", "bolsa", "contadoconliqui", "tarjeta", "mayorista", "cripto"]),
        valor: z.enum(["compra", "venta"]),
        revisarCadaMeses: zEntero(1, 36),
        diasAnticipacion: zEntero(0, 31),
        diasPorVencer: zEntero(1, 60),
        diasRenovacion: zEntero(1, 180),
        umbralFallos: zEntero(1, 20),
        timeoutSeg: zEntero(3, 60),
        diasAlertaSsl: zEntero(1, 90),
        maxIntentos: zEntero(3, 20),
        ventanaMinutos: zEntero(1, 120),
        bloqueoMinutos: zEntero(1, 1440),
        plantillaRecordatorio: zTexto(800),
        plantillaRecibo: zTexto(800),
        nombre: zTexto(80),
        razonSocial: zTextoOpc(150),
        cuit: zTextoOpc(20),
        domicilio: zTextoOpc(200),
      })
      .parse(o);
    await setConfig("cotizacion", { casa: d.casa, valor: d.valor }, c.actor.id);
    await setConfig("planes", { revisarCadaMeses: d.revisarCadaMeses, diasAnticipacion: d.diasAnticipacion }, c.actor.id);
    await setConfig("alertas", { diasPorVencer: d.diasPorVencer, diasRenovacion: d.diasRenovacion }, c.actor.id);
    await setConfig("monitoreo", { umbralFallos: d.umbralFallos, timeoutSeg: d.timeoutSeg, diasAlertaSsl: d.diasAlertaSsl }, c.actor.id);
    await setConfig("seguridad", { maxIntentos: d.maxIntentos, ventanaMinutos: d.ventanaMinutos, bloqueoMinutos: d.bloqueoMinutos }, c.actor.id);
    await setConfig("whatsapp", { plantillaRecordatorio: d.plantillaRecordatorio, plantillaRecibo: d.plantillaRecibo }, c.actor.id);
    await setConfig("sociedad", { nombre: d.nombre, razonSocial: d.razonSocial ?? "", cuit: d.cuit ?? "", domicilio: d.domicilio ?? "" }, c.actor.id);
    await auditar(c.actor, "configuracion.parametros", "Configuracion", null, d);
    return { mensaje: "Parámetros guardados." };
  });
}
