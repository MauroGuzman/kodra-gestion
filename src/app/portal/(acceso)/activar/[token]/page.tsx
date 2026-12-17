import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { sha256 } from "@/lib/cripto";
import { BotonEnviar, Campo, FormAccion } from "@/components/ui/Form";
import { activarAcceso } from "../../../acciones";

export const metadata: Metadata = { title: "Activar acceso", referrer: "no-referrer" };

export default async function ActivarPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = await prisma.oneTimeToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: { select: { nombre: true, email: true, activo: true, rol: true } } } });
  const valido = t && !t.usadoAt && t.expiraAt > new Date() && t.user.activo && t.user.rol === "CLIENTE";
  if (!valido) {
    return (
      <div className="space-y-2 text-center">
        <p className="font-medium">El enlace no es válido</p>
        <p className="text-sm text-k-muted">Puede haber vencido o ya haberse utilizado. Pedile uno nuevo a tu contacto en Kodra.</p>
        <a href="/portal/login" className="btn-secondary mt-2">
          Ir al ingreso
        </a>
      </div>
    );
  }
  return (
    <FormAccion action={activarAcceso}>
      <input type="hidden" name="token" value={token} />
      <div>
        <p className="font-medium">Hola, {t.user.nombre}</p>
        <p className="text-sm text-k-muted">
          Definí la contraseña para <b className="text-k-text">{t.user.email}</b>.
        </p>
      </div>
      <Campo nombre="nueva" etiqueta="Nueva contraseña" tipo="password" autoComplete="new-password" requerido ayuda="Mínimo 10 caracteres, con letras y números." />
      <Campo nombre="repetir" etiqueta="Repetir contraseña" tipo="password" autoComplete="new-password" requerido />
      <BotonEnviar className="btn-primary w-full" pendiente="Guardando…">
        {t.proposito === "ACTIVACION" ? "Activar mi acceso" : "Guardar contraseña"}
      </BotonEnviar>
    </FormAccion>
  );
}
