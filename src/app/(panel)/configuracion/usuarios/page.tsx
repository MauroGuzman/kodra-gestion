import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { Seccion, TablaWrap } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonAccion, BotonConfirmar, BotonEnviar, Campo, CampoSelect, FormAccion } from "@/components/ui/Form";
import { formatFechaHora } from "@/lib/fechas";
import { accionUsuarioInterno, crearUsuarioInterno } from "../acciones";
import { PassTemporal, ResetPassword } from "./PassTemporal";

export const metadata: Metadata = { title: "Usuarios" };

export default async function UsuariosPage() {
  const usuarios = await prisma.user.findMany({
    where: { rol: { in: ["SOCIO", "COLABORADOR"] } },
    orderBy: [{ rol: "desc" }, { nombre: "asc" }],
    include: { socio: { select: { numero: true } }, _count: { select: { colaboraciones: true } } },
  });
  return (
    <Seccion
      titulo="Socios administradores y colaboradores"
      acciones={
        <AbrirDialogo boton="+ Usuario" titulo="Nuevo usuario interno" className="btn-primary btn-sm">
          <FormAccion action={crearUsuarioInterno}>
            <Campo nombre="nombre" etiqueta="Nombre" requerido />
            <Campo nombre="email" etiqueta="Email" tipo="email" requerido />
            <CampoSelect
              nombre="rol"
              etiqueta="Rol"
              opciones={[
                { valor: "COLABORADOR", texto: "Colaborador (sólo proyectos asignados, sin finanzas)" },
                { valor: "SOCIO", texto: "Socio administrador (acceso total)" },
              ]}
              defecto="COLABORADOR"
            />
            <PassTemporal />
            <div className="flex justify-end">
              <BotonEnviar>Crear usuario</BotonEnviar>
            </div>
          </FormAccion>
        </AbrirDialogo>
      }
    >
      <TablaWrap>
        <table className="tabla">
          <thead>
            <tr>
              <th>Usuario</th>
              <th>Rol</th>
              <th className="hidden md:table-cell">Seguridad</th>
              <th className="hidden md:table-cell">Último acceso</th>
              <th className="text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id}>
                <td>
                  <span className="block font-medium">{u.nombre}</span>
                  <span className="text-xs text-k-dim">{u.email}</span>
                </td>
                <td>
                  {u.rol === "SOCIO" ? <span className="badge-ok">Socio {u.socio?.numero ?? ""}</span> : <span className="badge-info">Colaborador · {u._count.colaboraciones} proy.</span>}
                  {!u.activo && <span className="badge-danger ml-1">Inactivo</span>}
                </td>
                <td className="hidden md:table-cell">
                  <span className={u.totpHabilitado ? "badge-ok" : "badge-mute"}>{u.totpHabilitado ? "2FA activo" : "Sin 2FA"}</span>
                  {u.bloqueadoHasta && u.bloqueadoHasta > new Date() && <span className="badge-warn ml-1">Bloqueado</span>}
                  {!u.passwordCambiadaAt && <span className="badge-warn ml-1">Clave temporal</span>}
                </td>
                <td className="hidden text-k-muted md:table-cell">{formatFechaHora(u.ultimoAcceso)}</td>
                <td>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <ResetPassword id={u.id} action={accionUsuarioInterno} />
                    {u.bloqueadoHasta && u.bloqueadoHasta > new Date() && (
                      <BotonAccion action={accionUsuarioInterno} campos={{ id: u.id, op: "desbloquear" }}>
                        Desbloquear
                      </BotonAccion>
                    )}
                    {u.totpHabilitado && (
                      <BotonConfirmar action={accionUsuarioInterno} campos={{ id: u.id, op: "quitar2fa" }} titulo="Quitar 2FA" mensaje={`¿Quitar la verificación en dos pasos de ${u.nombre}? Usalo sólo si perdió su dispositivo.`}>
                        Quitar 2FA
                      </BotonConfirmar>
                    )}
                    {u.activo ? (
                      <BotonConfirmar action={accionUsuarioInterno} campos={{ id: u.id, op: "desactivar" }} titulo="Desactivar usuario" mensaje={`${u.nombre} no podrá ingresar y se cerrarán sus sesiones.`} textoConfirmar="Desactivar">
                        Desactivar
                      </BotonConfirmar>
                    ) : (
                      <BotonAccion action={accionUsuarioInterno} campos={{ id: u.id, op: "reactivar" }}>
                        Reactivar
                      </BotonAccion>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TablaWrap>
    </Seccion>
  );
}
