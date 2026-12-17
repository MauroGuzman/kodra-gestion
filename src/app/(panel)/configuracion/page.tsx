import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { Seccion } from "@/components/ui/Basicos";
import { BotonEnviar, CampoCheck, FormAccion } from "@/components/ui/Form";
import { guardarCuenta, guardarSocios } from "./acciones";

export const metadata: Metadata = { title: "Sociedad" };

export default async function SociedadPage() {
  const [socios, cuentas] = await Promise.all([
    prisma.socio.findMany({ orderBy: { numero: "asc" }, include: { user: { select: { email: true } } } }),
    prisma.cuenta.findMany({ orderBy: [{ tipo: "asc" }, { nombre: "asc" }] }),
  ]);
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Seccion titulo="Participación societaria">
        <FormAccion action={guardarSocios}>
          <p className="text-sm text-k-muted">
            Porcentaje de cada socio sobre el neto distribuible del mes. Por defecto 33,33 % cada uno; editable por acuerdo. Debe sumar 100 %.
          </p>
          {socios.map((s) => (
            <div key={s.id} className="grid grid-cols-[auto_1fr_110px_44px] items-end gap-2">
              <input type="hidden" name="socioId" value={s.id} />
              <span className="pb-2 text-sm text-k-dim">#{s.numero}</span>
              <div>
                <label className="label" htmlFor={`n-${s.id}`}>
                  Nombre {s.user?.email && <span className="text-k-dim">· {s.user.email}</span>}
                </label>
                <input id={`n-${s.id}`} name={`nombre_${s.id}`} defaultValue={s.nombre} className="input" />
              </div>
              <div>
                <label className="label" htmlFor={`p-${s.id}`}>
                  %
                </label>
                <input id={`p-${s.id}`} name={`porcentaje_${s.id}`} defaultValue={s.porcentaje.toFixed(4)} className="input num text-right" inputMode="decimal" />
              </div>
              <input type="color" name={`color_${s.id}`} defaultValue={s.color} className="h-10 w-11 cursor-pointer rounded-lg border border-k-border bg-k-bg2" aria-label="Color" />
            </div>
          ))}
          <BotonEnviar>Guardar participación</BotonEnviar>
        </FormAccion>
      </Seccion>
      <Seccion titulo="Cuentas: dónde entra y sale el dinero">
        <p className="mb-4 text-sm text-k-muted">
          Cada cobro y gasto indica si pasó por la Caja Común Kodra o por el bolsillo de un socio. Así se calculan reintegros y compensaciones.
        </p>
        <ul className="space-y-3">
          {cuentas.map((c) => (
            <li key={c.id} className="rounded-lg border border-k-border p-3">
              <FormAccion action={guardarCuenta} className="space-y-2">
                <input type="hidden" name="id" value={c.id} />
                <div className="flex items-center gap-2">
                  <span className="font-medium">{c.nombre}</span>
                  <span className={c.tipo === "CAJA_COMUN" ? "badge-ok" : "badge-info"}>{c.tipo === "CAJA_COMUN" ? "Caja común" : "Socio"}</span>
                </div>
                <input name="detalle" defaultValue={c.detalle ?? ""} className="input" placeholder="Banco / alias / billetera (sin datos sensibles)" />
                <div className="flex items-center justify-between">
                  <CampoCheck nombre="activa" etiqueta="Activa" defecto={c.activa} />
                  <BotonEnviar className="btn-secondary btn-sm">Guardar</BotonEnviar>
                </div>
              </FormAccion>
            </li>
          ))}
        </ul>
      </Seccion>
    </div>
  );
}
