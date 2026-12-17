import type { Metadata } from "next";
import Link from "next/link";
import { requierePanel, type SesionActiva } from "@/lib/auth/sesion";
import { filtroProyectosVisibles } from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { Encabezado, Kpi, Seccion, Tabs, Vacio } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonAccion, BotonConfirmar, BotonEnviar, Campo, CampoArea, CampoCheck, CampoSelect, FormAccion } from "@/components/ui/Form";
import { LineaAhora, NavegadorSemana } from "@/components/panel/NavegadorSemana";
import { LETRAS_DIAS, NOMBRES_DIAS, esISODate, formatFecha, hoy, lunesDe, sumarDias } from "@/lib/fechas";
import { formatNumero } from "@/lib/dinero";
import { LIMITE_HORAS_DIA, carriles, tareasDeSemana, type TareaSemana } from "@/modules/tareas/servicio";
import { borrarTarea, completarTarea, duplicarTarea, guardarTarea } from "./acciones";

export const metadata: Metadata = { title: "Tareas" };

const h = (n: number) => `${formatNumero(n, n % 1 === 0 ? 0 : 2)} h`;
const GRIS = "#64748B";

function finHora(inicio: string, horas: number) {
  const [a, b] = inicio.split(":").map(Number);
  const m = Math.round(a * 60 + b + horas * 60);
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

type Opc = Array<{ valor: string; texto: string }>;

function CamposTarea({ t, proyectos, personas, s, lunes }: { t?: TareaSemana; proyectos: Opc; personas: Opc; s: SesionActiva; lunes: string }) {
  const socio = s.usuario.rol === "SOCIO";
  return (
    <>
      {t && <input type="hidden" name="id" value={t.id} />}
      <Campo nombre="titulo" etiqueta="Título" defecto={t?.titulo} requerido />
      <CampoSelect nombre="proyectoId" etiqueta="Proyecto" opciones={proyectos} defecto={t?.proyectoId ?? ""} vacio={socio ? "Interno Kodra" : undefined} />
      {socio ? <CampoSelect nombre="responsableId" etiqueta="Responsable" opciones={personas} defecto={t?.responsableId ?? s.usuario.id} /> : <input type="hidden" name="responsableId" value={s.usuario.id} />}
      <div className="grid grid-cols-2 gap-3">
        <Campo nombre="fechaDesde" etiqueta="Desde" tipo="date" defecto={t?.desde ?? lunes} requerido />
        <Campo nombre="fechaHasta" etiqueta="Hasta" tipo="date" defecto={t?.hasta ?? sumarDias(lunes, 4)} requerido />
        <Campo nombre="horasDiarias" etiqueta="Horas por día" inputMode="decimal" defecto={t ? String(t.hd).replace(".", ",") : "2"} requerido />
        <Campo nombre="horaInicio" etiqueta="Hora de inicio (opcional)" tipo="time" defecto={t?.horaInicio ?? ""} />
      </div>
      <CampoCheck nombre="incluyeFinDeSemana" etiqueta="Incluir sábados y domingos" defecto={t?.incluyeFinDeSemana ?? false} />
      <CampoArea nombre="notas" etiqueta="Notas" defecto={t?.notas} filas={2} />
    </>
  );
}

function Acciones({ t, editable, form }: { t: TareaSemana; editable: boolean; form: React.ReactNode }) {
  if (!editable) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      <BotonAccion action={completarTarea} campos={{ id: t.id }} className="btn-ghost btn-sm px-2" titulo={t.completada ? "Marcar como pendiente" : "Marcar como completada"}>
        {t.completada ? "↺ Reabrir" : "✓ Completar"}
      </BotonAccion>
      <AbrirDialogo boton="Editar" titulo="Editar tarea" className="btn-ghost btn-sm px-2">
        {form}
      </AbrirDialogo>
      <BotonAccion action={duplicarTarea} campos={{ id: t.id }} className="btn-ghost btn-sm px-2" titulo="Duplicar en la semana siguiente">
        Duplicar →
      </BotonAccion>
      <BotonConfirmar action={borrarTarea} campos={{ id: t.id }} titulo="Eliminar tarea" mensaje={`¿Eliminar "${t.titulo}"?`} textoConfirmar="Eliminar" className="btn-ghost btn-sm px-2 text-red-300">
        Eliminar
      </BotonConfirmar>
    </div>
  );
}

function Dias({ t }: { t: TareaSemana }) {
  const todos = t.incluyeFinDeSemana ? t.indicesDias.length === 7 : t.indicesDias.length === 5 && t.indicesDias.every((i) => i < 5);
  if (todos) return <span className="text-k-mint">{t.incluyeFinDeSemana ? "Toda la semana" : "Toda la semana (L a V)"}</span>;
  return (
    <span className="inline-flex gap-0.5 font-mono" aria-label={`Días: ${t.indicesDias.map((i) => NOMBRES_DIAS[i]).join(", ")}`}>
      {LETRAS_DIAS.map((l, i) => (
        <span key={i} className={`flex h-4 w-4 items-center justify-center rounded text-[10px] ${t.indicesDias.includes(i) ? "bg-k-brand/20 text-k-mint" : "text-k-dim"}`}>
          {l}
        </span>
      ))}
    </span>
  );
}

export default async function TareasPage({ searchParams }: { searchParams: Promise<{ semana?: string; vista?: string; persona?: string }> }) {
  const s = await requierePanel();
  const sp = await searchParams;
  const hoyISO = hoy();
  const lunesHoy = lunesDe(hoyISO);
  const lunes = esISODate(sp.semana) ? lunesDe(sp.semana!) : lunesHoy;
  const vista = sp.vista === "calendario" ? "calendario" : "tarjetas";
  const socio = s.usuario.rol === "SOCIO";

  const [usuarios, proyectos] = await Promise.all([
    prisma.user.findMany({ where: { activo: true, rol: { in: ["SOCIO", "COLABORADOR"] } }, select: { id: true, nombre: true, rol: true }, orderBy: [{ rol: "asc" }, { nombre: "asc" }] }),
    prisma.proyecto.findMany({ where: { ...filtroProyectosVisibles(s), estado: { not: "CERRADO" } }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
  ]);
  const persona = sp.persona && usuarios.some((u) => u.id === sp.persona) ? sp.persona : null;
  const sem = await tareasDeSemana(lunes, s, persona);
  const optsProy = proyectos.map((p) => ({ valor: p.id, texto: p.nombre }));
  const optsPers = usuarios.map((u) => ({ valor: u.id, texto: `${u.nombre}${u.rol === "COLABORADOR" ? " (colaborador)" : ""}` }));
  const editable = (t: TareaSemana) => socio || t.responsableId === s.usuario.id || t.creadoPorId === s.usuario.id;
  const formTarea = (t?: TareaSemana) => (
    <FormAccion action={guardarTarea}>
      <CamposTarea t={t} proyectos={optsProy} personas={optsPers} s={s} lunes={lunes} />
      <div className="flex justify-end">
        <BotonEnviar>Guardar</BotonEnviar>
      </div>
    </FormAccion>
  );
  const url = (extra: Record<string, string | null>) => {
    const u = new URLSearchParams();
    const v: Record<string, string | null> = { semana: lunes === lunesHoy ? null : lunes, vista: vista === "tarjetas" ? null : vista, persona, ...extra };
    for (const [k, x] of Object.entries(v)) if (x) u.set(k, x);
    const q = u.toString();
    return `/tareas${q ? `?${q}` : ""}`;
  };
  const etiqueta = `${formatFecha(lunes).slice(0, 5)} al ${formatFecha(sumarDias(lunes, 6))}`;
  const maxDia = Math.max(LIMITE_HORAS_DIA, ...sem.porDia);
  const excesoDia = (i: number) => sem.excesos.filter((e) => e.i === i);

  // ---- Vista tarjetas: columnas por proyecto (RF-TAR-04/05)
  const grupos = new Map<string, { id: string | null; nombre: string; color: string; tareas: TareaSemana[]; horas: number }>();
  for (const t of sem.tareas) {
    const k = t.proyectoId ?? "interno";
    const g = grupos.get(k) ?? { id: t.proyectoId, nombre: t.proyecto?.nombre ?? "Interno Kodra", color: t.proyecto?.color ?? GRIS, tareas: [], horas: 0 };
    g.tareas.push(t);
    g.horas += t.horasSemana;
    grupos.set(k, g);
  }
  const columnas = [...grupos.values()].sort((a, b) => b.horas - a.horas);

  // ---- Vista calendario (RF-TAR-06)
  const conHora = sem.tareas.filter((t) => t.horaInicio);
  const inicios = conHora.map((t) => Number(t.horaInicio!.slice(0, 2)));
  const fines = conHora.map((t) => Math.ceil(Number(t.horaInicio!.slice(0, 2)) + Number(t.horaInicio!.slice(3)) / 60 + t.hd));
  const desdeHora = Math.min(8, ...inicios);
  const hastaHora = Math.min(24, Math.max(20, ...fines));
  const PX = 48;

  return (
    <>
      <Encabezado
        titulo="Tareas de la semana"
        subtitulo="Agenda del equipo de lunes a domingo, por proyecto y franja horaria."
        acciones={
          (socio || optsProy.length > 0) && (
            <AbrirDialogo boton="+ Tarea" titulo="Nueva tarea">
              {formTarea()}
            </AbrirDialogo>
          )
        }
      />
      <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <NavegadorSemana lunesActual={lunes} lunesHoy={lunesHoy} etiqueta={etiqueta} />
        <form className="flex items-center gap-2">
          {lunes !== lunesHoy && <input type="hidden" name="semana" value={lunes} />}
          {vista !== "tarjetas" && <input type="hidden" name="vista" value={vista} />}
          <label htmlFor="f-persona" className="text-xs text-k-muted">
            Integrante
          </label>
          <select id="f-persona" name="persona" defaultValue={persona ?? ""} className="input w-auto py-1.5">
            <option value="">Todo el equipo</option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
          </select>
          <button className="btn-secondary btn-sm">Filtrar</button>
        </form>
      </div>

      {/* RF-TAR-03: totales y gráfico diario */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi etiqueta="Horas de la semana" valor={h(sem.total)} />
        <Kpi etiqueta="Promedio diario" valor={h(sem.promedioDiario)} detalle="Sobre días con carga" />
        <Kpi etiqueta="Completadas" valor={h(sem.completadas)} detalle={sem.total ? `${formatNumero((sem.completadas / sem.total) * 100, 0)} % del total` : undefined} tono="ok" />
        <Kpi etiqueta={`Excesos (> ${LIMITE_HORAS_DIA} h/día)`} valor={sem.excesos.length} tono={sem.excesos.length ? "danger" : "normal"} detalle={sem.excesos.length ? [...new Set(sem.excesos.map((e) => e.persona))].join(", ") : "Carga dentro del límite"} />
      </div>
      <Seccion titulo="Carga diaria" className="mb-5">
        <div className="mb-3 flex flex-wrap gap-4 text-xs text-k-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-k-brand" /> Completadas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-k-brand/35" /> Pendientes
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-red-300">⚠</span> Integrante con más de {LIMITE_HORAS_DIA} h ese día
          </span>
        </div>
        <div className="grid grid-cols-7 gap-2">
          {sem.dias.map((d, i) => {
            const tot = sem.porDia[i];
            const comp = sem.completadasPorDia[i];
            const exc = excesoDia(i);
            const detalle = sem.personas.filter((p) => p.porDia[i] > 0).map((p) => `${p.nombre}: ${h(p.porDia[i])}`);
            return (
              <div key={d} className="flex flex-col items-center" title={`${NOMBRES_DIAS[i]} ${formatFecha(d)} · ${h(tot)} (${h(comp)} completadas)${detalle.length ? `\n${detalle.join("\n")}` : ""}`}>
                <span className="num mb-1 text-xs">{tot ? h(tot) : "—"}</span>
                <div className="flex h-28 w-full max-w-[44px] flex-col justify-end gap-[2px]">
                  {tot - comp > 0 && <div className="w-full rounded-t bg-k-brand/35" style={{ height: `${((tot - comp) / maxDia) * 100}%` }} />}
                  {comp > 0 && <div className={`w-full bg-k-brand ${tot - comp > 0 ? "" : "rounded-t"}`} style={{ height: `${(comp / maxDia) * 100}%` }} />}
                </div>
                <span className={`mt-1 text-xs ${d === hoyISO ? "font-semibold text-k-mint" : "text-k-muted"}`}>
                  {LETRAS_DIAS[i]} {d.slice(8)}
                </span>
                {exc.length > 0 && (
                  <span className="mt-0.5 text-center text-[10px] leading-tight text-red-300">
                    ⚠ {exc.map((e) => `${e.persona.split(" ")[0]} ${h(e.horas)}`).join(", ")}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </Seccion>

      <Tabs
        activo={vista}
        items={[
          { valor: "tarjetas", texto: "Por proyecto", href: url({ vista: null }) },
          { valor: "calendario", texto: "Calendario", href: url({ vista: "calendario" }) },
        ]}
      />

      {sem.tareas.length === 0 ? (
        <Vacio titulo="Sin tareas esta semana" texto="Cargá tareas con su rango de fechas y horas diarias para ver la carga del equipo." />
      ) : vista === "tarjetas" ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {columnas.map((g) => (
            <section key={g.id ?? "interno"} className="rounded-xl border border-k-border bg-k-bg2">
              <header className="flex items-center justify-between gap-2 border-b border-k-border px-3 py-2.5">
                <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: g.color }} />
                  {g.id ? (
                    <Link href={`/proyectos/${g.id}`} className="truncate hover:text-k-mint">
                      {g.nombre}
                    </Link>
                  ) : (
                    <span>{g.nombre}</span>
                  )}
                </h2>
                <span className="num shrink-0 text-xs text-k-muted">{h(g.horas)} / semana</span>
              </header>
              <ul className="space-y-2 p-2">
                {g.tareas.map((t) => (
                  <li key={t.id} className={`rounded-lg border border-k-border bg-k-card p-3 ${t.completada ? "opacity-60" : ""}`}>
                    <p className={`text-sm font-medium ${t.completada ? "line-through" : ""}`}>{t.titulo}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-k-muted">
                      <span className="h-2 w-2 rounded-full" style={{ background: t.responsable.color }} />
                      {t.responsable.nombre}
                      {t.completada && <span className="badge-ok ml-1">Completada</span>}
                    </p>
                    <div className="mt-2 text-xs">
                      <Dias t={t} />
                    </div>
                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                      <dt className="text-k-dim">Horas diarias</dt>
                      <dd className="num text-right">{h(t.hd)}</dd>
                      <dt className="text-k-dim">Horario</dt>
                      <dd className="num text-right">{t.horaInicio ? `${t.horaInicio} a ${finHora(t.horaInicio, t.hd)}` : "Sin hora"}</dd>
                      <dt className="text-k-dim">Total semana</dt>
                      <dd className="num text-right">{h(t.horasSemana)}</dd>
                      {t.variasSemanas && (
                        <>
                          <dt className="text-k-dim">Acumulado ({formatFecha(t.desde).slice(0, 5)} al {formatFecha(t.hasta).slice(0, 5)})</dt>
                          <dd className="num text-right">{h(t.horasTotales)}</dd>
                        </>
                      )}
                    </dl>
                    {t.notas && <p className="mt-2 whitespace-pre-line text-xs text-k-dim">{t.notas}</p>}
                    <Acciones t={t} editable={editable(t)} form={formTarea(t)} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[52px_repeat(7,1fr)] border-b border-k-border text-xs">
              <span />
              {sem.dias.map((d, i) => (
                <div key={d} className={`px-2 py-2 text-center ${d === hoyISO ? "font-semibold text-k-mint" : "text-k-muted"}`}>
                  {NOMBRES_DIAS[i].slice(0, 3)} {d.slice(8)}
                </div>
              ))}
            </div>
            {/* Fila "sin hora" */}
            <div className="grid grid-cols-[52px_repeat(7,1fr)] border-b border-k-border">
              <span className="px-1 py-2 text-right text-[10px] text-k-dim">Sin hora</span>
              {sem.dias.map((d, i) => (
                <div key={d} className="space-y-1 border-l border-k-border p-1">
                  {sem.tareas
                    .filter((t) => !t.horaInicio && t.indicesDias.includes(i))
                    .map((t) => (
                      <div key={t.id} className={`truncate rounded px-1.5 py-1 text-[11px] ${t.completada ? "line-through opacity-60" : ""}`} style={{ background: `${t.proyecto?.color ?? GRIS}33`, borderLeft: `3px solid ${t.proyecto?.color ?? GRIS}` }} title={`${t.titulo} · ${t.responsable.nombre} · ${h(t.hd)}`}>
                        {t.titulo} <span className="text-k-dim">· {h(t.hd)}</span>
                      </div>
                    ))}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-[52px_repeat(7,1fr)]">
              <div className="relative" style={{ height: (hastaHora - desdeHora) * PX }}>
                {Array.from({ length: hastaHora - desdeHora }, (_, k) => (
                  <span key={k} className="absolute right-1 -translate-y-1/2 text-[10px] text-k-dim" style={{ top: k * PX }}>
                    {k > 0 ? `${String(desdeHora + k).padStart(2, "0")}:00` : ""}
                  </span>
                ))}
              </div>
              {sem.dias.map((d, i) => {
                const bloques = carriles(
                  conHora
                    .filter((t) => t.indicesDias.includes(i))
                    .map((t) => {
                      const ini = Number(t.horaInicio!.slice(0, 2)) + Number(t.horaInicio!.slice(3)) / 60;
                      return { t, inicio: ini, fin: ini + t.hd };
                    })
                );
                return (
                  <div key={d} className={`relative border-l border-k-border ${d === hoyISO ? "bg-k-brand/[0.03]" : ""}`} style={{ height: (hastaHora - desdeHora) * PX }}>
                    {Array.from({ length: hastaHora - desdeHora }, (_, k) => (
                      <div key={k} className="absolute inset-x-0 border-t border-k-border/50" style={{ top: k * PX }} />
                    ))}
                    {bloques.map(({ t, inicio, carril, carriles: n }) => {
                      const color = t.proyecto?.color ?? GRIS;
                      return (
                        <div
                          key={t.id}
                          className={`absolute z-10 overflow-hidden rounded-md px-1.5 py-1 text-[11px] leading-tight ${t.completada ? "opacity-50" : ""}`}
                          style={{ top: (inicio - desdeHora) * PX + 1, height: Math.max(t.hd * PX - 2, 18), left: `calc(${(carril / n) * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)`, background: `${color}33`, borderLeft: `3px solid ${color}` }}
                          title={`${t.titulo}\n${t.proyecto?.nombre ?? "Interno Kodra"} · ${t.responsable.nombre}\n${t.horaInicio} a ${finHora(t.horaInicio!, t.hd)}`}
                        >
                          <p className={`truncate font-medium ${t.completada ? "line-through" : ""}`}>{t.titulo}</p>
                          <p className="truncate text-k-muted">
                            {t.horaInicio}–{finHora(t.horaInicio!, t.hd)} · {t.responsable.nombre.split(" ")[0]}
                          </p>
                        </div>
                      );
                    })}
                    {d === hoyISO && <LineaAhora desdeHora={desdeHora} hastaHora={hastaHora} pxPorHora={PX} tz={env.timezone} />}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
