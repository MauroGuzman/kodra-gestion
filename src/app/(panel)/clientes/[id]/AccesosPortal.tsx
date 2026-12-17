import type { User } from "@prisma/client";
import { Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonAccion, BotonConfirmar, BotonEnviar, Campo, CampoCheck, FormAccion } from "@/components/ui/Form";
import { formatFechaHora } from "@/lib/fechas";
import { accionAcceso, crearAcceso } from "./acciones";
import { EnlaceGenerado, RestablecerAcceso } from "./EnlaceGenerado";

/** Accesos al portal del cliente (RF-POR-01/02). */
export function AccesosPortal({ clienteId, usuarios }: { clienteId: string; usuarios: User[] }) {
  return (
    <Seccion
      titulo="Accesos al portal"
      acciones={
        <AbrirDialogo boton="+ Acceso" titulo="Nuevo acceso al portal" className="btn-secondary btn-sm">
          <FormAccion action={crearAcceso}>
            <input type="hidden" name="clienteId" value={clienteId} />
            <Campo nombre="nombre" etiqueta="Nombre" requerido />
            <Campo nombre="email" etiqueta="Email" tipo="email" requerido />
            <CampoCheck nombre="esAdminCliente" etiqueta="Perfil administrador del cliente" ayuda="Puede aprobar presupuestos y es el único perfil habilitado para SSO y la API de clientes." />
            <EnlaceGenerado />
            <div className="flex justify-end">
              <BotonEnviar>Crear y enviar enlace</BotonEnviar>
            </div>
          </FormAccion>
        </AbrirDialogo>
      }
    >
      {usuarios.length === 0 ? (
        <p className="text-sm text-k-muted">El cliente todavía no tiene accesos al portal.</p>
      ) : (
        <ul className="space-y-3">
          {usuarios.map((u) => (
            <li key={u.id} className="rounded-lg border border-k-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{u.nombre}</span>
                {u.esAdminCliente && <span className="badge-info">Admin</span>}
                {u.creadoPorSso && <span className="badge-mute">SSO</span>}
                {!u.activo && <span className="badge-danger">Desactivado</span>}
                {u.activo && !u.passwordHash && !u.creadoPorSso && <span className="badge-warn">Pendiente de activar</span>}
              </div>
              <p className="text-xs text-k-dim">{u.email}</p>
              <p className="text-xs text-k-dim">Último acceso: {formatFechaHora(u.ultimoAcceso)}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <RestablecerAcceso userId={u.id} action={accionAcceso} />
                {u.activo ? (
                  <BotonAccion action={accionAcceso} campos={{ userId: u.id, op: "desactivar" }}>
                    Desactivar
                  </BotonAccion>
                ) : (
                  <BotonAccion action={accionAcceso} campos={{ userId: u.id, op: "reactivar" }}>
                    Reactivar
                  </BotonAccion>
                )}
                <BotonConfirmar action={accionAcceso} campos={{ userId: u.id, op: "eliminar" }} titulo="Eliminar acceso" mensaje={`¿Eliminar el acceso de ${u.email}? Esta acción no se puede deshacer.`} textoConfirmar="Eliminar">
                  Eliminar
                </BotonConfirmar>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  );
}
