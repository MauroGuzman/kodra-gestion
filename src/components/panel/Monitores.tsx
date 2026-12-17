import type { Monitor } from "@prisma/client";
import { AbrirDialogo, BotonAccion, BotonConfirmar, BotonEnviar, Campo, FormAccion } from "@/components/ui/Form";
import { formatFechaHora } from "@/lib/fechas";
import { formatNumero } from "@/lib/dinero";
import { ESTADO_MONITOR } from "@/lib/etiquetas";
import { diasSsl, resumen24h, type Tramo } from "@/modules/monitoreo/servicio";
import { borrarMonitor, chequearAhora, guardarMonitor, pausarMonitor } from "@/app/(panel)/monitoreo/acciones";

export function CamposMonitor({ proyectoId, m, proyectos, umbral }: { proyectoId?: string; m?: Monitor; proyectos?: Array<{ valor: string; texto: string }>; umbral: number }) {
  return (
    <>
      {proyectoId ? (
        <input type="hidden" name="proyectoId" value={proyectoId} />
      ) : (
        <div>
          <label className="label" htmlFor="mon-proy">
            Proyecto
          </label>
          <select id="mon-proy" name="proyectoId" className="input" required>
            {(proyectos ?? []).map((p) => (
              <option key={p.valor} value={p.valor}>
                {p.texto}
              </option>
            ))}
          </select>
        </div>
      )}
      {m && <input type="hidden" name="id" value={m.id} />}
      <Campo nombre="nombre" etiqueta="Nombre" defecto={m?.nombre} requerido placeholder="Sitio en producción" />
      <Campo nombre="url" etiqueta="URL a vigilar" tipo="url" defecto={m?.url} requerido placeholder="https://" />
      <div className="grid grid-cols-2 gap-3">
        <Campo nombre="intervaloMinutos" etiqueta="Frecuencia (minutos)" tipo="number" min={1} max={1440} defecto={String(m?.intervaloMinutos ?? 5)} requerido />
        <Campo nombre="umbralFallos" etiqueta="Fallos para alertar" tipo="number" min={1} max={20} defecto={String(m?.umbralFallos ?? umbral)} />
      </div>
      <Campo nombre="textoEsperado" etiqueta="Texto esperado en la respuesta (opcional)" defecto={m?.textoEsperado} ayuda="Si no aparece en el HTML, el chequeo cuenta como fallo." />
    </>
  );
}

const COLOR_TRAMO: Record<Tramo["estado"], string> = { ok: "bg-k-brand", parcial: "bg-amber-400", caido: "bg-red-500", sin: "bg-k-card2" };

function Tramos({ tramos }: { tramos: Tramo[] }) {
  return (
    <div className="flex h-7 items-stretch gap-[2px]" role="img" aria-label="Disponibilidad de las últimas 24 horas por hora">
      {tramos.map((t, i) => (
        <span
          key={i}
          className={`flex-1 rounded-sm ${COLOR_TRAMO[t.estado]}`}
          title={`${formatFechaHora(t.desde)} · ${t.disponibilidad === null ? "sin datos" : `${formatNumero(t.disponibilidad * 100, 1)} % en línea (${t.chequeos} chequeos)`}`}
        />
      ))}
    </div>
  );
}

type MonitorConProyecto = Monitor & { proyecto?: { id: string; nombre: string } };

export async function ListaMonitores({ monitores, umbral, diasAlertaSsl }: { monitores: MonitorConProyecto[]; umbral: number; diasAlertaSsl: number }) {
  const resumen = await resumen24h(monitores.map((m) => m.id));
  return (
    <ul className="space-y-3">
      {monitores.map((m) => {
        const r = resumen.get(m.id)!;
        const ssl = diasSsl(m.sslVenceAt);
        const estado = m.pausado ? "Pausado" : ESTADO_MONITOR[m.estado];
        const claseEstado = m.pausado ? "badge" : m.estado === "EN_LINEA" ? "badge-ok" : m.estado === "CAIDO" ? "badge-danger" : "badge";
        return (
          <li key={m.id} className="rounded-xl border border-k-border bg-k-bg2 p-3 sm:p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {m.nombre} <span className={claseEstado}>{estado}</span>
                  {m.fallosConsecutivos > 0 && !m.pausado && <span className="text-xs text-amber-300">{m.fallosConsecutivos} fallo(s) seguidos</span>}
                </p>
                <p className="truncate text-xs text-k-muted">
                  <a href={m.url} target="_blank" rel="noopener noreferrer" className="hover:text-k-text">
                    {m.url}
                  </a>
                  {m.proyecto && (
                    <>
                      {" · "}
                      <a href={`/proyectos/${m.proyecto.id}?s=monitoreo`} className="link">
                        {m.proyecto.nombre}
                      </a>
                    </>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-1.5">
                <BotonAccion action={chequearAhora} campos={{ id: m.id }} titulo="Ejecutar chequeo ahora">
                  Chequear ahora
                </BotonAccion>
                <BotonAccion action={pausarMonitor} campos={{ id: m.id, pausar: m.pausado ? "0" : "1" }} className="btn-ghost btn-sm">
                  {m.pausado ? "Reanudar" : "Pausar"}
                </BotonAccion>
                <AbrirDialogo boton="Editar" titulo="Editar monitor" className="btn-ghost btn-sm">
                  <FormAccion action={guardarMonitor}>
                    <CamposMonitor proyectoId={m.proyectoId} m={m} umbral={umbral} />
                    <div className="flex justify-end">
                      <BotonEnviar>Guardar</BotonEnviar>
                    </div>
                  </FormAccion>
                </AbrirDialogo>
                <BotonConfirmar action={borrarMonitor} campos={{ id: m.id }} titulo="Eliminar monitor" mensaje={`¿Eliminar "${m.nombre}" y todo su historial de chequeos e incidentes?`} textoConfirmar="Eliminar">
                  Eliminar
                </BotonConfirmar>
              </div>
            </div>
            <div className="mt-3">
              <Tramos tramos={r.tramos} />
              <div className="mt-1 flex justify-between text-[10px] text-k-dim">
                <span>hace 24 h</span>
                <span>ahora</span>
              </div>
            </div>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-k-dim">Disponibilidad 24 h</dt>
                <dd className="num text-sm">{r.disponibilidad === null ? "—" : `${formatNumero(r.disponibilidad, 2)} %`}</dd>
              </div>
              <div>
                <dt className="text-k-dim">Latencia promedio</dt>
                <dd className="num text-sm">{r.latenciaProm === null ? "—" : `${formatNumero(r.latenciaProm)} ms`}</dd>
              </div>
              <div>
                <dt className="text-k-dim">Certificado SSL</dt>
                <dd className={`num text-sm ${ssl !== null && ssl < 0 ? "text-red-300" : ssl !== null && ssl <= diasAlertaSsl ? "text-amber-300" : ""}`}>
                  {ssl === null ? "—" : ssl < 0 ? `Vencido hace ${-ssl} días` : `${ssl} días restantes`}
                </dd>
              </div>
              <div>
                <dt className="text-k-dim">Último chequeo</dt>
                <dd className="text-sm">{m.ultimoChequeo ? formatFechaHora(m.ultimoChequeo) : "—"}</dd>
              </div>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
