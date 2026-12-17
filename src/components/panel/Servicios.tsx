import Link from "next/link";
import type { ConsumoCosto, CostoServicio, Renovacion } from "@prisma/client";
import { AbrirDialogo, BotonEnviar, Campo, CampoArea, CampoCheck, CampoImporte, CampoSelect, FormAccion } from "@/components/ui/Form";
import { CATEGORIA_COSTO, TIPO_RENOVACION, opciones } from "@/lib/etiquetas";
import { formatMonto, formatNumero } from "@/lib/dinero";
import { aISO, diffDias, formatFecha, hoy, nombrePeriodoCap } from "@/lib/fechas";
import { accionConfirmarRenovacion, accionConsolidar, accionConsumo, guardarCosto, guardarRenovacion } from "@/app/(panel)/servicios/acciones";
import { Vacio } from "@/components/ui/Basicos";

const MONEDAS = [
  { valor: "USD", texto: "USD" },
  { valor: "ARS", texto: "ARS" },
];

export function CamposCosto({ proyectoId, c }: { proyectoId: string; c?: CostoServicio }) {
  return (
    <>
      <input type="hidden" name="proyectoId" value={proyectoId} />
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo nombre="nombre" etiqueta="Servicio" defecto={c?.nombre} placeholder="VPS dedicado, OpenAI API, Twilio…" requerido className="sm:col-span-2" />
        <Campo nombre="proveedor" etiqueta="Proveedor" defecto={c?.proveedor} />
        <CampoSelect nombre="categoria" etiqueta="Categoría" opciones={opciones(CATEGORIA_COSTO)} defecto={c?.categoria ?? "HOSTING"} />
        <CampoSelect nombre="modalidad" etiqueta="Modalidad" opciones={[{ valor: "FIJO", texto: "Fijo (mismo importe mensual)" }, { valor: "VARIABLE", texto: "Variable (según consumo)" }]} defecto={c?.modalidad ?? "FIJO"} />
        <CampoSelect nombre="moneda" etiqueta="Moneda de origen" opciones={MONEDAS} defecto={c?.moneda ?? "USD"} />
        <CampoImporte nombre="montoFijo" etiqueta="Importe mensual (si es fijo)" defecto={c?.montoFijo ? formatNumero(c.montoFijo) : undefined} />
      </div>
      <CampoArea nombre="notas" etiqueta="Notas" defecto={c?.notas} filas={2} />
      <CampoCheck nombre="activo" etiqueta="Activo" defecto={c?.activo ?? true} />
    </>
  );
}

export function ListaCostos({ costos, periodo, proyectoId, mostrarProyecto }: { costos: Array<CostoServicio & { consumos: ConsumoCosto[]; proyecto?: { id: string; nombre: string } }>; periodo: string; proyectoId?: string; mostrarProyecto?: boolean }) {
  if (costos.length === 0) return <Vacio titulo="Sin costos de servicios" texto="Registrá hosting, APIs, modelos de IA o mensajería para trasladarlos al cliente." />;
  const pendientes = costos.filter((c) => c.activo && c.consumos.some((x) => x.periodo === periodo && !x.cobroId));
  return (
    <div className="space-y-3">
      {proyectoId && (
        <FormAccion action={accionConsolidar} className="flex flex-wrap items-end gap-2 rounded-lg border border-k-border bg-k-bg2 p-3">
          <input type="hidden" name="proyectoId" value={proyectoId} />
          <div>
            <label className="label" htmlFor="per-cons">
              Consolidar en un cobro al cliente
            </label>
            <input id="per-cons" type="month" name="periodo" defaultValue={periodo} className="input" />
          </div>
          <BotonEnviar className="btn-primary" pendiente="Consolidando…">
            Generar cobro "costos de servicios"
          </BotonEnviar>
          <p className="w-full text-xs text-k-dim">Suma los costos fijos y los consumos variables cargados del mes, un cobro por moneda de origen.{pendientes.length ? ` Hay ${pendientes.length} consumo(s) listos para consolidar.` : ""}</p>
        </FormAccion>
      )}
      <ul className="divide-y divide-k-border rounded-xl border border-k-border">
        {costos.map((c) => {
          const actual = c.consumos.find((x) => x.periodo === periodo);
          const falta = c.activo && c.modalidad === "VARIABLE" && !actual;
          return (
            <li key={c.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{c.nombre}</span>
                  <span className="badge-mute">{CATEGORIA_COSTO[c.categoria]}</span>
                  <span className={c.modalidad === "FIJO" ? "badge-info" : "badge-warn"}>{c.modalidad === "FIJO" ? "Fijo" : "Variable"}</span>
                  {!c.activo && <span className="badge-mute">Inactivo</span>}
                  {falta && <span className="badge-danger">Falta cargar {nombrePeriodoCap(periodo)}</span>}
                </div>
                <p className="text-xs text-k-dim">
                  {mostrarProyecto && c.proyecto && (
                    <Link href={`/proyectos/${c.proyecto.id}?s=costos`} className="hover:text-k-mint">
                      {c.proyecto.nombre} ·{" "}
                    </Link>
                  )}
                  {c.proveedor ?? "—"} · {c.modalidad === "FIJO" && c.montoFijo ? `${formatMonto(c.montoFijo, c.moneda)}/mes` : "según consumo"}
                  {actual && ` · ${nombrePeriodoCap(periodo)}: ${formatMonto(actual.monto, actual.moneda)}${actual.cobroId ? " (consolidado)" : ""}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {c.modalidad === "VARIABLE" && c.activo && (
                  <AbrirDialogo boton="Cargar consumo" titulo={`Consumo · ${c.nombre}`} className={falta ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>
                    <FormAccion action={accionConsumo}>
                      <input type="hidden" name="costoId" value={c.id} />
                      <Campo nombre="periodo" etiqueta="Mes" tipo="month" defecto={periodo} requerido />
                      <CampoImporte nombre="monto" etiqueta={`Consumo del mes (${c.moneda})`} defecto={actual ? formatNumero(actual.monto) : undefined} requerido />
                      <div className="flex justify-end">
                        <BotonEnviar>Guardar consumo</BotonEnviar>
                      </div>
                    </FormAccion>
                  </AbrirDialogo>
                )}
                <AbrirDialogo boton="Editar" titulo="Editar costo" className="btn-ghost btn-sm">
                  <FormAccion action={guardarCosto}>
                    <CamposCosto proyectoId={c.proyectoId} c={c} />
                    <div className="flex justify-end">
                      <BotonEnviar>Guardar</BotonEnviar>
                    </div>
                  </FormAccion>
                </AbrirDialogo>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function CamposRenovacion({ proyectoId, r }: { proyectoId: string; r?: Renovacion }) {
  return (
    <>
      <input type="hidden" name="proyectoId" value={proyectoId} />
      {r && <input type="hidden" name="id" value={r.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoSelect nombre="tipo" etiqueta="Tipo" opciones={opciones(TIPO_RENOVACION)} defecto={r?.tipo ?? "DOMINIO"} />
        <Campo nombre="descripcion" etiqueta="Descripción" defecto={r?.descripcion} placeholder="cliente.com.ar" requerido />
        <Campo nombre="proveedor" etiqueta="Proveedor" defecto={r?.proveedor} placeholder="NIC Argentina, Hostinger…" />
        <Campo nombre="vencimiento" etiqueta="Vencimiento" tipo="date" defecto={aISO(r?.vencimiento)} requerido />
        <CampoImporte nombre="costo" etiqueta="Costo" defecto={r?.costo ? formatNumero(r.costo) : undefined} />
        <CampoSelect nombre="moneda" etiqueta="Moneda" opciones={MONEDAS} defecto={r?.moneda ?? "USD"} />
        <Campo nombre="periodicidadMeses" etiqueta="Periodicidad (meses)" tipo="number" defecto={r?.periodicidadMeses ?? 12} min={1} max={120} />
      </div>
      <CampoCheck nombre="renovacionAutomatica" etiqueta="Renovación automática en el proveedor" defecto={r?.renovacionAutomatica} />
      <CampoCheck nombre="trasladarACliente" etiqueta="Trasladar el costo al cliente" defecto={r?.trasladarACliente ?? true} />
      <CampoCheck nombre="activa" etiqueta="Activa" defecto={r?.activa ?? true} />
    </>
  );
}

export function ListaRenovaciones({ items, mostrarProyecto, diasAviso }: { items: Array<Renovacion & { proyecto?: { id: string; nombre: string; cliente?: { nombre: string } } }>; mostrarProyecto?: boolean; diasAviso: number }) {
  if (items.length === 0) return <Vacio titulo="Sin renovaciones" texto="Cargá dominios, hosting, certificados y licencias para recibir avisos antes del vencimiento." />;
  const h = hoy();
  return (
    <ul className="divide-y divide-k-border rounded-xl border border-k-border">
      {items.map((r) => {
        const dias = diffDias(h, aISO(r.vencimiento)!);
        const clase = !r.activa ? "badge-mute" : dias < 0 ? "badge-danger" : dias <= diasAviso ? "badge-warn" : "badge-ok";
        const texto = !r.activa ? "Inactiva" : dias < 0 ? `Vencida hace ${-dias} d` : dias === 0 ? "Vence hoy" : `Vence en ${dias} d`;
        return (
          <li key={r.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{r.descripcion}</span>
                <span className="badge-mute">{TIPO_RENOVACION[r.tipo]}</span>
                <span className={clase}>{texto}</span>
                {r.renovacionAutomatica && <span className="badge-info">Auto</span>}
              </div>
              <p className="text-xs text-k-dim">
                {mostrarProyecto && r.proyecto && (
                  <Link href={`/proyectos/${r.proyecto.id}?s=renovaciones`} className="hover:text-k-mint">
                    {r.proyecto.nombre} ·{" "}
                  </Link>
                )}
                {r.proveedor ?? "—"} · vence {formatFecha(r.vencimiento)} · cada {r.periodicidadMeses} mes(es)
                {r.costo && ` · ${formatMonto(r.costo, r.moneda)}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {r.activa && (
                <AbrirDialogo boton="Confirmar renovación" titulo="Confirmar renovación" className={dias <= diasAviso ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>
                  <FormAccion action={accionConfirmarRenovacion}>
                    <input type="hidden" name="id" value={r.id} />
                    <p className="text-sm text-k-muted">El vencimiento se extenderá {r.periodicidadMeses} mes(es) desde el {formatFecha(r.vencimiento)}.</p>
                    <CampoCheck nombre="generarCobro" etiqueta="Generar el cobro al cliente" defecto={r.trasladarACliente} />
                    <CampoImporte nombre="monto" etiqueta={`Monto a cobrar (${r.moneda})`} defecto={r.costo ? formatNumero(r.costo) : undefined} />
                    <div className="flex justify-end">
                      <BotonEnviar>Confirmar</BotonEnviar>
                    </div>
                  </FormAccion>
                </AbrirDialogo>
              )}
              <AbrirDialogo boton="Editar" titulo="Editar renovación" className="btn-ghost btn-sm">
                <FormAccion action={guardarRenovacion}>
                  <CamposRenovacion proyectoId={r.proyectoId} r={r} />
                  <div className="flex justify-end">
                    <BotonEnviar>Guardar</BotonEnviar>
                  </div>
                </FormAccion>
              </AbrirDialogo>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
