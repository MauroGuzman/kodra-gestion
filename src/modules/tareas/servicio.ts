/**
 * Agenda semanal del equipo (RF-TAR-01..07). Una tarea ocupa `horasDiarias` en
 * cada día de su rango [fechaDesde, fechaHasta]; los sábados y domingos sólo
 * cuentan si `incluyeFinDeSemana`.
 */
import type { Prisma, Tarea } from "@prisma/client";
import { prisma } from "@/lib/db";
import { aDate, aISO, diaSemana, diasSemana, maxISO, minISO, sumarDias, type ISODate } from "@/lib/fechas";
import type { SesionActiva } from "@/lib/auth/sesion";

export const LIMITE_HORAS_DIA = 8;

export function diasActivos(t: Pick<Tarea, "fechaDesde" | "fechaHasta" | "incluyeFinDeSemana">, desde?: ISODate, hasta?: ISODate): ISODate[] {
  const a = desde ? maxISO(aISO(t.fechaDesde)!, desde) : aISO(t.fechaDesde)!;
  const b = hasta ? minISO(aISO(t.fechaHasta)!, hasta) : aISO(t.fechaHasta)!;
  const out: ISODate[] = [];
  for (let d = a; d <= b && out.length < 800; d = sumarDias(d, 1)) if (t.incluyeFinDeSemana || diaSemana(d) < 5) out.push(d);
  return out;
}

/** Tareas visibles: socios ven todo; colaboradores, las propias y las de sus proyectos. */
export function filtroTareasVisibles(s: SesionActiva): Prisma.TareaWhereInput {
  if (s.usuario.rol === "SOCIO") return {};
  return { OR: [{ responsableId: s.usuario.id }, { proyecto: { colaboradores: { some: { userId: s.usuario.id } } } }] };
}

export async function puedeEditarTarea(s: SesionActiva, t: Pick<Tarea, "responsableId" | "creadoPorId">) {
  return s.usuario.rol === "SOCIO" || t.responsableId === s.usuario.id || t.creadoPorId === s.usuario.id;
}

export type TareaSemana = Awaited<ReturnType<typeof tareasDeSemana>>["tareas"][number];

export async function tareasDeSemana(lunes: ISODate, s: SesionActiva, responsableId?: string | null) {
  const domingo = sumarDias(lunes, 6);
  const dias = diasSemana(lunes);
  const where: Prisma.TareaWhereInput = {
    AND: [filtroTareasVisibles(s), { fechaDesde: { lte: aDate(domingo) } }, { fechaHasta: { gte: aDate(lunes) } }, responsableId ? { responsableId } : {}],
  };
  const raw = await prisma.tarea.findMany({
    where,
    include: { proyecto: { select: { id: true, nombre: true, color: true } }, responsable: { select: { id: true, nombre: true, color: true } } },
    orderBy: [{ horaInicio: "asc" }, { createdAt: "asc" }],
  });
  const tareas = raw
    .map((t) => {
      const enSemana = diasActivos(t, lunes, domingo);
      const total = diasActivos(t);
      const hd = Number(t.horasDiarias);
      return {
        ...t,
        hd,
        desde: aISO(t.fechaDesde)!,
        hasta: aISO(t.fechaHasta)!,
        diasSemana: enSemana,
        indicesDias: enSemana.map((d) => diaSemana(d)),
        horasSemana: Math.round(enSemana.length * hd * 100) / 100,
        horasTotales: Math.round(total.length * hd * 100) / 100,
        variasSemanas: aISO(t.fechaDesde)! < lunes || aISO(t.fechaHasta)! > domingo,
      };
    })
    .filter((t) => t.diasSemana.length > 0);

  // Carga por persona y por día.
  const personas = new Map<string, { id: string; nombre: string; color: string; porDia: number[] }>();
  const porDia = dias.map(() => 0);
  const completadasPorDia = dias.map(() => 0);
  for (const t of tareas) {
    const p = personas.get(t.responsable.id) ?? { ...t.responsable, porDia: dias.map(() => 0) };
    for (const i of t.indicesDias) {
      p.porDia[i] += t.hd;
      porDia[i] += t.hd;
      if (t.completada) completadasPorDia[i] += t.hd;
    }
    personas.set(p.id, p);
  }
  const total = porDia.reduce((a, b) => a + b, 0);
  const diasConCarga = porDia.filter((h) => h > 0).length;
  const excesos = [...personas.values()].flatMap((p) => p.porDia.map((h, i) => ({ persona: p.nombre, dia: dias[i], i, horas: h })).filter((x) => x.horas > LIMITE_HORAS_DIA));
  return {
    dias,
    tareas,
    personas: [...personas.values()],
    porDia,
    completadasPorDia,
    total,
    completadas: completadasPorDia.reduce((a, b) => a + b, 0),
    promedioDiario: diasConCarga ? total / diasConCarga : 0,
    excesos,
  };
}

/** Distribuye bloques superpuestos en carriles paralelos (vista calendario). */
export function carriles<T extends { inicio: number; fin: number }>(bloques: T[]): Array<T & { carril: number; carriles: number }> {
  const orden = [...bloques].sort((a, b) => a.inicio - b.inicio || b.fin - a.fin);
  const res: Array<T & { carril: number; carriles: number }> = [];
  let grupo: Array<T & { carril: number; carriles: number }> = [];
  let finGrupo = -1;
  const cerrar = () => {
    const n = Math.max(1, ...grupo.map((g) => g.carril + 1));
    for (const g of grupo) g.carriles = n;
    res.push(...grupo);
    grupo = [];
  };
  for (const b of orden) {
    if (b.inicio >= finGrupo && grupo.length) cerrar();
    const ocupados = grupo.filter((g) => g.fin > b.inicio).map((g) => g.carril);
    let c = 0;
    while (ocupados.includes(c)) c++;
    grupo.push({ ...b, carril: c, carriles: 1 });
    finGrupo = Math.max(finGrupo, b.fin);
  }
  if (grupo.length) cerrar();
  return res;
}
