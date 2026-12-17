"use client";
/**
 * Tabla de cobros con selección múltiple → pago agrupado (RF-COB-04) o recibo combinado.
 */
import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { EstadoAccion } from "@/lib/acciones";
import { BotonConfirmar, BotonEnviar, Campo, CampoArea, CampoImporte, CampoSelect, Dialogo, FormAccion } from "@/components/ui/Form";
import { Icono } from "@/components/Icono";

export type FilaCobro = {
  id: string;
  proyectoId: string;
  proyecto: string;
  cliente: string;
  clienteId: string;
  tipo: string;
  descripcion: string;
  monto: string;
  pagado: string;
  saldo: string;
  moneda: "ARS" | "USD";
  vencimiento: string; // dd/mm/aaaa
  vencimientoISO: string;
  estado: "PENDIENTE" | "PARCIAL" | "PAGADO" | "ANULADO";
  vencido: boolean;
  wa: string | null;
  motivoAnulacion?: string | null;
};

type A = (p: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

const fmt = (v: string, m: "ARS" | "USD") =>
  `${m === "USD" ? "US$" : "$"} ${Number(v).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function claseEstado(f: FilaCobro) {
  if (f.estado === "PAGADO") return "badge-ok";
  if (f.estado === "ANULADO") return "badge-mute";
  if (f.vencido) return "badge-danger";
  if (f.estado === "PARCIAL") return "badge-warn";
  return "badge-info";
}
const ETQ: Record<string, string> = { PENDIENTE: "Pendiente", PARCIAL: "Parcial", PAGADO: "Pagado", ANULADO: "Anulado" };

export function TablaCobros({
  filas,
  cuentas,
  hoy,
  acciones,
  seleccionable = true,
  mostrarProyecto = true,
}: {
  filas: FilaCobro[];
  cuentas: Array<{ valor: string; texto: string }>;
  hoy: string;
  acciones: { pagar: A; recibo: A; anular: A; reabrir: A; editar: A };
  seleccionable?: boolean;
  mostrarProyecto?: boolean;
}) {
  const [sel, setSel] = useState<string[]>([]);
  const [modo, setModo] = useState<null | "pagar" | "editar">(null);
  const [editando, setEditando] = useState<FilaCobro | null>(null);
  const router = useRouter();
  const abiertas = filas.filter((f) => f.estado === "PENDIENTE" || f.estado === "PARCIAL");
  const seleccionadas = useMemo(() => filas.filter((f) => sel.includes(f.id)), [filas, sel]);
  const [recEstado, recDispatch] = useActionState(acciones.recibo, {});
  useEffect(() => {
    if (recEstado.ok && recEstado.datos?.documentoId) {
      window.open(`/api/documentos/${recEstado.datos.documentoId}/pdf`, "_blank");
      router.refresh();
    } else if (recEstado.error) alert(recEstado.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recEstado.ts]);

  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const pagar = (ids: string[]) => {
    setSel(ids);
    setModo("pagar");
  };
  const mismoCliente = new Set(seleccionadas.map((s) => s.clienteId)).size <= 1;

  return (
    <>
      {seleccionable && sel.length > 0 && (
        <div className="sticky top-16 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-k-brand/40 bg-k-card2 p-3 shadow-glow">
          <span className="text-sm">
            {sel.length} seleccionado(s) ·{" "}
            <span className="num">
              {["ARS", "USD"]
                .map((m) => {
                  const t = seleccionadas.filter((s) => s.moneda === m).reduce((a, s) => a + Number(s.saldo), 0);
                  return t ? fmt(String(t), m as "ARS" | "USD") : null;
                })
                .filter(Boolean)
                .join(" + ")}
            </span>
          </span>
          <div className="ml-auto flex gap-2">
            {seleccionadas.every((s) => s.estado === "PENDIENTE" || s.estado === "PARCIAL") && (
              <button className="btn-primary btn-sm" onClick={() => setModo("pagar")}>
                Registrar pago múltiple
              </button>
            )}
            {mismoCliente && (
              <form action={recDispatch}>
                {sel.map((id) => (
                  <input key={id} type="hidden" name="cobro" value={id} />
                ))}
                <BotonEnviar className="btn-secondary btn-sm" pendiente="Emitiendo…">
                  Recibo combinado PDF
                </BotonEnviar>
              </form>
            )}
            <button className="btn-ghost btn-sm" onClick={() => setSel([])}>
              Limpiar
            </button>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr>
                {seleccionable && (
                  <th className="w-8">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos"
                      className="h-4 w-4 accent-[#10B981]"
                      checked={abiertas.length > 0 && abiertas.every((f) => sel.includes(f.id))}
                      onChange={(e) => setSel(e.target.checked ? abiertas.map((f) => f.id) : [])}
                    />
                  </th>
                )}
                <th>Concepto</th>
                <th>Vence</th>
                <th>Estado</th>
                <th className="text-right">Monto</th>
                <th className="text-right">Saldo</th>
                <th className="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id}>
                  {seleccionable && (
                    <td>
                      <input type="checkbox" className="h-4 w-4 accent-[#10B981]" checked={sel.includes(f.id)} onChange={() => toggle(f.id)} aria-label={`Seleccionar ${f.descripcion}`} />
                    </td>
                  )}
                  <td className="min-w-[220px]">
                    <span className="block">{f.descripcion}</span>
                    <span className="text-xs text-k-dim">
                      {f.tipo}
                      {mostrarProyecto && (
                        <>
                          {" · "}
                          <Link href={`/proyectos/${f.proyectoId}?s=cobros`} className="hover:text-k-mint">
                            {f.proyecto}
                          </Link>{" "}
                          · {f.cliente}
                        </>
                      )}
                    </span>
                    {f.motivoAnulacion && <span className="block text-xs text-k-dim">Motivo: {f.motivoAnulacion}</span>}
                  </td>
                  <td className={`num whitespace-nowrap ${f.vencido ? "text-red-300" : ""}`}>{f.vencimiento}</td>
                  <td>
                    <span className={claseEstado(f)}>{f.vencido && f.estado !== "PAGADO" && f.estado !== "ANULADO" ? "Vencido" : ETQ[f.estado]}</span>
                  </td>
                  <td className="num whitespace-nowrap text-right">{fmt(f.monto, f.moneda)}</td>
                  <td className="num whitespace-nowrap text-right font-medium">{f.estado === "ANULADO" ? "—" : fmt(f.saldo, f.moneda)}</td>
                  <td>
                    <div className="flex justify-end gap-1">
                      {(f.estado === "PENDIENTE" || f.estado === "PARCIAL") && (
                        <button className="btn-primary btn-sm" onClick={() => pagar([f.id])}>
                          Pagar
                        </button>
                      )}
                      {f.wa && f.estado !== "PAGADO" && f.estado !== "ANULADO" && (
                        <a href={f.wa} target="_blank" rel="noopener noreferrer" className="btn-ghost btn-sm" title="Recordatorio por WhatsApp" aria-label="Recordatorio por WhatsApp">
                          <Icono nombre="whatsapp" />
                        </a>
                      )}
                      {f.estado !== "ANULADO" && f.estado !== "PAGADO" && (
                        <button
                          className="btn-ghost btn-sm"
                          title="Editar"
                          aria-label="Editar"
                          onClick={() => {
                            setEditando(f);
                            setModo("editar");
                          }}
                        >
                          <Icono nombre="editar" />
                        </button>
                      )}
                      {f.estado === "PENDIENTE" && (
                        <BotonConfirmar action={acciones.anular} campos={{ id: f.id }} titulo="Anular cobro" mensaje={`¿Anular "${f.descripcion}"? Queda registrado en la bitácora y se puede reabrir.`} conMotivo="Motivo (opcional)" textoConfirmar="Anular" className="btn-ghost btn-sm">
                          Anular
                        </BotonConfirmar>
                      )}
                      {f.estado === "ANULADO" && (
                        <BotonConfirmar action={acciones.reabrir} campos={{ id: f.id }} titulo="Reabrir cobro" mensaje="El cobro vuelve a estar pendiente." textoConfirmar="Reabrir" peligro={false} className="btn-secondary btn-sm">
                          Reabrir
                        </BotonConfirmar>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modo === "pagar" && seleccionadas.length > 0 && (
        <Dialogo titulo={seleccionadas.length > 1 ? `Pago múltiple (${seleccionadas.length} cobros)` : "Registrar pago"} alCerrar={() => setModo(null)} ancho="max-w-xl">
          <FormAccion
            action={acciones.pagar}
            alExito={(e) => {
              setSel([]);
              setModo(null);
              if (e.datos?.documentoId && confirm(`${e.mensaje}\n¿Abrir el comprobante PDF?`)) window.open(`/api/documentos/${e.datos.documentoId}/pdf`, "_blank");
            }}
          >
            <div className="space-y-3">
              {seleccionadas.map((s) => (
                <div key={s.id} className="rounded-lg border border-k-border p-3">
                  <input type="hidden" name="cobro" value={s.id} />
                  <p className="text-sm">{s.descripcion}</p>
                  <p className="mb-2 text-xs text-k-dim">
                    {s.proyecto} · saldo {fmt(s.saldo, s.moneda)}
                  </p>
                  <CampoImporte nombre={`monto_${s.id}`} etiqueta={`Importe a acreditar (${s.moneda})`} defecto={Number(s.saldo).toLocaleString("es-AR", { minimumFractionDigits: 2 })} />
                </div>
              ))}
            </div>
            {seleccionadas.some((s) => s.moneda === "USD") && <p className="text-xs text-k-dim">Los importes en USD se registran con la cotización del día de acreditación y su equivalente en pesos.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo nombre="fecha" etiqueta="Fecha de acreditación" tipo="date" defecto={hoy} requerido />
              <CampoSelect
                nombre="medio"
                etiqueta="Medio"
                opciones={[
                  { valor: "TRANSFERENCIA", texto: "Transferencia" },
                  { valor: "EFECTIVO", texto: "Efectivo" },
                  { valor: "BILLETERA_VIRTUAL", texto: "Billetera virtual" },
                  { valor: "CRIPTO", texto: "Cripto" },
                  { valor: "OTRO", texto: "Otro" },
                ]}
                defecto="TRANSFERENCIA"
              />
              <CampoSelect nombre="cuentaId" etiqueta="¿Dónde ingresó el dinero?" opciones={cuentas} defecto={cuentas[0]?.valor} className="sm:col-span-2" />
            </div>
            <CampoArea nombre="notas" etiqueta="Notas" filas={2} />
            <div className="flex justify-end">
              <BotonEnviar pendiente="Registrando…">Registrar pago</BotonEnviar>
            </div>
          </FormAccion>
        </Dialogo>
      )}

      {modo === "editar" && editando && (
        <Dialogo titulo="Editar cobro" alCerrar={() => setModo(null)}>
          <FormAccion action={acciones.editar} alExito={() => setModo(null)}>
            <input type="hidden" name="id" value={editando.id} />
            <Campo nombre="descripcion" etiqueta="Descripción" defecto={editando.descripcion} requerido />
            <CampoImporte nombre="monto" etiqueta={`Monto (${editando.moneda})`} defecto={Number(editando.monto).toLocaleString("es-AR", { minimumFractionDigits: 2 })} requerido />
            <Campo nombre="fechaVencimiento" etiqueta="Vencimiento" tipo="date" defecto={editando.vencimientoISO} requerido />
            <div className="flex justify-end">
              <BotonEnviar>Guardar</BotonEnviar>
            </div>
          </FormAccion>
        </Dialogo>
      )}
    </>
  );
}
