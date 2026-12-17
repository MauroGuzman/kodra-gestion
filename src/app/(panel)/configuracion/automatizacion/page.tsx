import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { Seccion, TablaWrap } from "@/components/ui/Basicos";
import { BotonConfirmar } from "@/components/ui/Form";
import { formatFechaHora } from "@/lib/fechas";
import { construirResumenSemanal, JOBS, type NombreJob } from "@/modules/automatizacion/jobs";
import { ejecutarAhora } from "./acciones";

export const metadata: Metadata = { title: "Procesos automáticos" };

const HORARIO: Record<NombreJob, string> = {
  diario: "Todos los días a las 07:00",
  monitores: "Cada minuto (según la frecuencia de cada monitor)",
  semanal: "Lunes a las 08:00 (semana anterior)",
  limpieza: "Todos los días a las 03:30",
};

export default async function Automatizacion() {
  const [corridas, ultimos, emails, resumen] = await Promise.all([
    prisma.jobRun.findMany({ where: { nombre: { not: "monitores" } }, orderBy: { inicio: "desc" }, take: 40 }),
    Promise.all((Object.keys(JOBS) as NombreJob[]).map((n) => prisma.jobRun.findFirst({ where: { nombre: n }, orderBy: { inicio: "desc" } }))),
    prisma.emailLog.findMany({ orderBy: { createdAt: "desc" }, take: 25 }),
    construirResumenSemanal(),
  ]);
  const ultimoMonitor = await prisma.monitor.findFirst({ where: { ultimoChequeo: { not: null } }, orderBy: { ultimoChequeo: "desc" }, select: { ultimoChequeo: true } });

  return (
    <div className="space-y-5">
      {!env.smtp.host && (
        <p className="rounded-lg border border-k-warn/40 bg-k-warn/10 px-3 py-2 text-sm text-amber-200">
          El SMTP no está configurado (variables SMTP_*): los emails quedan registrados como no enviados.
        </p>
      )}
      <Seccion titulo="Procesos programados">
        <ul className="divide-y divide-k-border">
          {(Object.keys(JOBS) as NombreJob[]).map((n, i) => {
            const u = ultimos[i];
            const ultimo = n === "monitores" ? (ultimoMonitor?.ultimoChequeo ? `Último chequeo ${formatFechaHora(ultimoMonitor.ultimoChequeo)}` : "Sin chequeos todavía") : u ? `${u.ok === false ? "Falló" : u.ok ? "OK" : "En curso"} · ${formatFechaHora(u.inicio)}` : "Nunca ejecutado";
            return (
              <li key={n} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{JOBS[n]}</p>
                  <p className="text-xs text-k-muted">
                    {HORARIO[n]} · <span className={u?.ok === false ? "text-red-300" : ""}>{ultimo}</span>
                  </p>
                </div>
                <BotonConfirmar action={ejecutarAhora} campos={{ job: n }} titulo="Ejecutar ahora" mensaje={`¿Ejecutar "${JOBS[n]}" ahora?${n === "semanal" ? " Se enviará el email a los tres socios." : ""}`} textoConfirmar="Ejecutar" peligro={false} className="btn-secondary btn-sm">
                  Ejecutar ahora
                </BotonConfirmar>
              </li>
            );
          })}
        </ul>
      </Seccion>

      <Seccion
        titulo={`Vista previa · ${resumen.titulo}`}
        acciones={
          <BotonConfirmar action={ejecutarAhora} campos={{ job: "semanal" }} titulo="Enviar resumen semanal" mensaje="Se enviará este resumen por email a los tres socios." textoConfirmar="Enviar" peligro={false} className="btn-primary btn-sm">
            Enviar ahora
          </BotonConfirmar>
        }
      >
        <iframe title="Vista previa del resumen semanal" srcDoc={resumen.html} sandbox="" className="h-[560px] w-full rounded-lg border border-k-border bg-k-bg" />
      </Seccion>

      <div className="grid gap-5 xl:grid-cols-2">
        <Seccion titulo="Historial de ejecuciones">
          <TablaWrap>
            <table className="tabla text-xs">
              <thead>
                <tr>
                  <th>Inicio</th>
                  <th>Proceso</th>
                  <th>Resultado</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {corridas.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap">{formatFechaHora(r.inicio)}</td>
                    <td>{JOBS[r.nombre as NombreJob] ?? r.nombre}</td>
                    <td className={r.ok === false ? "text-red-300" : r.ok ? "text-k-mint" : ""}>{r.ok === false ? "Error" : r.ok ? "OK" : "En curso"}</td>
                    <td className="max-w-[18rem] truncate font-mono text-[10px] text-k-muted" title={JSON.stringify(r.detalle)}>
                      {JSON.stringify(r.detalle)}
                    </td>
                  </tr>
                ))}
                {corridas.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-k-dim">
                      Sin ejecuciones registradas.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </TablaWrap>
        </Seccion>
        <Seccion titulo="Emails enviados">
          <TablaWrap>
            <table className="tabla text-xs">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Asunto</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {emails.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">{formatFechaHora(e.createdAt)}</td>
                    <td className="max-w-[16rem] truncate" title={`${e.asunto} → ${e.para}`}>
                      {e.asunto}
                    </td>
                    <td className={e.ok ? "text-k-mint" : "text-red-300"} title={e.error ?? ""}>
                      {e.ok ? "Enviado" : "No enviado"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TablaWrap>
        </Seccion>
      </div>
    </div>
  );
}
