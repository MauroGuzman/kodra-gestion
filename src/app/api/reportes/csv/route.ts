import { leerSesion } from "@/lib/auth/sesion";
import { esPeriodo, moverPeriodo, periodoActual } from "@/lib/fechas";
import { evolucionMensual, periodosEntre, reportesRango } from "@/modules/reportes/servicio";

/** Exportación CSV (separador ";" y coma decimal, compatible con Excel en español). */
export async function GET(req: Request) {
  const s = await leerSesion("PANEL");
  if (!s || s.pendiente2fa || s.usuario.rol !== "SOCIO") return new Response("No autorizado", { status: 401 });
  const u = new URL(req.url);
  const hasta = esPeriodo(u.searchParams.get("hasta")) ? u.searchParams.get("hasta")! : periodoActual();
  const desde = esPeriodo(u.searchParams.get("desde")) ? u.searchParams.get("desde")! : moverPeriodo(hasta, -11);
  const periodos = periodosEntre(desde, hasta);
  const [evo, rango] = await Promise.all([evolucionMensual(periodos), reportesRango(desde, hasta)]);
  const n = (v: { toFixed(d: number): string }) => v.toFixed(2).replace(".", ",");
  const esc = (t: string) => `"${t.replace(/"/g, '""')}"`;
  const lineas = [
    "Evolución mensual",
    "Mes;Cobrado;Otros ingresos;Gastos;Neto",
    ...evo.map((e) => [e.periodo, n(e.cobrado), n(e.otros), n(e.gastos), n(e.neto)].join(";")),
    "",
    "Ingresos por tipo de cobro",
    "Tipo;Total",
    ...rango.porTipo.map((t) => [esc(t.tipo), n(t.total)].join(";")),
    "",
    "Facturación por cliente",
    "Cliente;Total",
    ...rango.porCliente.map((c) => [esc(c.nombre), n(c.total)].join(";")),
    "",
    "Margen por proyecto",
    "Proyecto;Cliente;Cobrado;Gastos;Neto",
    ...rango.margenes.map((m) => [esc(m.nombre), esc(m.cliente), n(m.cobrado), n(m.gastos), n(m.neto)].join(";")),
  ];
  return new Response("\uFEFF" + lineas.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="kodra-reporte-${desde}-${hasta}.csv"`, "Cache-Control": "no-store" },
  });
}
