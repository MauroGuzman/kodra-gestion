import { requierePortal } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { Encabezado, Seccion } from "@/components/ui/Basicos";
import { BotonEnviar, Campo, FormAccion } from "@/components/ui/Form";
import { Activar2fa } from "@/components/ui/Activar2fa";
import { cambiarPasswordPortal, portalConfirmar2fa, portalDesactivar2fa, portalIniciar2fa } from "../../acciones";

export const metadata = { title: "Mi cuenta" };

export default async function PortalCuenta() {
  const s = await requierePortal();
  const u = await prisma.user.findUniqueOrThrow({ where: { id: s.usuario.id }, select: { email: true, nombre: true, passwordHash: true, totpHabilitado: true, esAdminCliente: true, creadoPorSso: true } });
  const tienePass = !!u.passwordHash;
  return (
    <>
      <Encabezado titulo="Mi cuenta" subtitulo={`${u.nombre} · ${u.email}${u.esAdminCliente ? " · administrador de la empresa" : ""}`} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Seccion titulo={tienePass ? "Cambiar contraseña" : "Definir contraseña"}>
          {!tienePass && <p className="mb-3 text-sm text-k-muted">Ingresaste desde el sistema de tu empresa. Si querés, definí una contraseña para entrar también con tu email.</p>}
          <FormAccion action={cambiarPasswordPortal} resetAlExito>
            {tienePass && <Campo nombre="actual" etiqueta="Contraseña actual" tipo="password" autoComplete="current-password" requerido />}
            <Campo nombre="nueva" etiqueta="Nueva contraseña" tipo="password" autoComplete="new-password" requerido ayuda="Mínimo 10 caracteres, con letras y números." />
            <Campo nombre="repetir" etiqueta="Repetir contraseña" tipo="password" autoComplete="new-password" requerido />
            <div className="flex justify-end">
              <BotonEnviar>Guardar</BotonEnviar>
            </div>
          </FormAccion>
        </Seccion>
        <Seccion titulo="Verificación en dos pasos (2FA)">
          {u.totpHabilitado ? (
            <FormAccion action={portalDesactivar2fa}>
              <p className="text-sm text-k-mint">La verificación en dos pasos está activa.</p>
              <Campo nombre="codigo" etiqueta="Código actual para desactivarla" inputMode="numeric" autoComplete="one-time-code" requerido />
              <div className="flex justify-end">
                <BotonEnviar className="btn-danger">Desactivar 2FA</BotonEnviar>
              </div>
            </FormAccion>
          ) : tienePass ? (
            <Activar2fa iniciar={portalIniciar2fa} confirmar={portalConfirmar2fa} />
          ) : (
            <p className="text-sm text-k-muted">Definí primero una contraseña para poder activar la verificación en dos pasos.</p>
          )}
        </Seccion>
      </div>
    </>
  );
}
