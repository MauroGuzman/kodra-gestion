import type { Metadata } from "next";
import { requierePanel } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { Encabezado, Seccion } from "@/components/ui/Basicos";
import { BotonEnviar, Campo, FormAccion } from "@/components/ui/Form";
import { Activar2fa } from "@/components/ui/Activar2fa";
import { formatFechaHora } from "@/lib/fechas";
import { accionCambiarPassword, accionConfirmar2fa, accionDesactivar2fa, accionIniciar2fa } from "./acciones";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function CuentaPage() {
  const s = await requierePanel();
  const [u, intentos] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: s.usuario.id } }),
    prisma.loginAttempt.findMany({ where: { email: s.usuario.email }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  return (
    <>
      <Encabezado titulo="Mi cuenta" subtitulo={`${u.nombre} · ${u.email}`} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Seccion titulo="Cambiar contraseña">
          <FormAccion action={accionCambiarPassword} resetAlExito>
            <Campo nombre="actual" etiqueta="Contraseña actual" tipo="password" autoComplete="current-password" requerido />
            <Campo nombre="nueva" etiqueta="Nueva contraseña" tipo="password" autoComplete="new-password" requerido ayuda="Mínimo 10 caracteres, con letras y números." />
            <Campo nombre="repetir" etiqueta="Repetir nueva contraseña" tipo="password" autoComplete="new-password" requerido />
            <BotonEnviar>Actualizar contraseña</BotonEnviar>
          </FormAccion>
        </Seccion>
        <Seccion titulo="Verificación en dos pasos (2FA)">
          {u.totpHabilitado ? (
            <FormAccion action={accionDesactivar2fa}>
              <p className="text-sm">
                <span className="badge-ok">Activa</span> Tu cuenta pide un código TOTP al ingresar.
              </p>
              <Campo nombre="codigo" etiqueta="Para desactivarla, ingresá un código actual" inputMode="numeric" requerido />
              <BotonEnviar className="btn-danger">Desactivar 2FA</BotonEnviar>
            </FormAccion>
          ) : (
            <Activar2fa iniciar={accionIniciar2fa} confirmar={accionConfirmar2fa} />
          )}
        </Seccion>
        <Seccion titulo="Últimos intentos de ingreso" className="lg:col-span-2">
          <ul className="divide-y divide-k-border text-sm">
            {intentos.map((i) => (
              <li key={i.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{formatFechaHora(i.createdAt)}</span>
                <span className="text-k-dim">{i.ip}</span>
                <span className={i.exito ? "badge-ok" : "badge-danger"}>{i.exito ? "Correcto" : `Fallido${i.motivo ? ` (${i.motivo})` : ""}`}</span>
              </li>
            ))}
          </ul>
        </Seccion>
      </div>
    </>
  );
}
