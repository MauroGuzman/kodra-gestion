/**
 * Worker de procesos programados (RF-AUT-01/02/03). Corre en un contenedor aparte
 * con la misma imagen: `node dist/worker.js`. Horarios en la zona del estudio.
 */
import cron from "node-cron";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { hoy } from "@/lib/fechas";
import { ejecutarJob, tareaDiaria, tareaLimpieza, tareaMonitores, tareaSemanal } from "@/modules/automatizacion/jobs";

const tz = env.timezone;
const log = (...a: unknown[]) => console.log(new Date().toISOString(), "[worker]", ...a);

async function diarioSiFalta() {
  // Recuperación: si el contenedor estuvo apagado a la hora programada, corre al iniciar.
  const desde = new Date(`${hoy()}T00:00:00-03:00`);
  const ya = await prisma.jobRun.count({ where: { nombre: "diario", ok: true, inicio: { gte: desde } } });
  if (!ya) log("diario (recuperación)", await ejecutarJob("diario", () => tareaDiaria()));
}

async function main() {
  await prisma.$queryRaw`SELECT 1`;
  log(`iniciado · zona ${tz}`);

  cron.schedule("0 7 * * *", async () => log("diario", await ejecutarJob("diario", () => tareaDiaria())), { timezone: tz });
  cron.schedule("* * * * *", async () => {
    const r = await ejecutarJob("monitores", () => tareaMonitores(), { registrar: false });
    if (r.error || (r.resultado && r.resultado.chequeados)) log("monitores", r.error ?? r.resultado);
  }, { timezone: tz });
  cron.schedule("0 8 * * 1", async () => log("semanal", await ejecutarJob("semanal", () => tareaSemanal())), { timezone: tz });
  cron.schedule("30 3 * * *", async () => log("limpieza", await ejecutarJob("limpieza", () => tareaLimpieza())), { timezone: tz });

  await diarioSiFalta();
}

let cerrando = false;
for (const s of ["SIGTERM", "SIGINT"] as const) {
  process.on(s, async () => {
    if (cerrando) return;
    cerrando = true;
    log(`recibido ${s}, cerrando…`);
    cron.getTasks().forEach((t) => t.stop());
    await prisma.$disconnect();
    process.exit(0);
  });
}

main().catch(async (e) => {
  console.error("[worker] error fatal", e);
  await prisma.$disconnect();
  process.exit(1);
});
