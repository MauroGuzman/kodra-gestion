import type { Proyecto } from "@prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonEnviar, Campo, CampoCheck, FormAccion } from "@/components/ui/Form";
import { DatoDevuelto, Diagnostico } from "@/components/ui/DatoDevuelto";
import { formatFechaHora } from "@/lib/fechas";
import { AUD_API, AUD_SSO, MAX_VIDA_API_SEG, MAX_VIDA_SSO_SEG } from "@/modules/integracion/tokens";
import { configurarAccesoExterno, generarPasePrueba, generarTokenApiPrueba, probarToken, revelarClave, rotarClave } from "../../acciones";

function Codigo({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-lg border border-k-border bg-k-bg2 p-3 font-mono text-[11px] leading-relaxed text-k-muted">{children}</pre>;
}

export async function SeccionAcceso({ proyecto: p }: { proyecto: Proyecto }) {
  const [rotadoPor, usuariosPortal, usosSso] = await Promise.all([
    p.secretoRotadoPorId ? prisma.user.findUnique({ where: { id: p.secretoRotadoPorId }, select: { nombre: true } }) : null,
    prisma.user.count({ where: { rol: "CLIENTE", clienteId: p.clienteId } }),
    prisma.ssoTokenUso.count({ where: { proyectoId: p.id, usadoAt: { gte: new Date(Date.now() - 30 * 86400000) } } }),
  ]);
  const base = env.appUrl;

  return (
    <div className="space-y-5">
      <Seccion titulo="Configuración">
        <FormAccion action={configurarAccesoExterno}>
          <input type="hidden" name="id" value={p.id} />
          <CampoCheck nombre="ssoHabilitado" etiqueta="Permitir ingreso al portal por SSO desde el sistema del cliente" defecto={p.ssoHabilitado} />
          <CampoCheck nombre="ssoAutoCrearUsuario" etiqueta="Crear automáticamente el usuario del portal en su primer ingreso por SSO" defecto={p.ssoAutoCrearUsuario} />
          <CampoCheck nombre="apiClientesHabilitada" etiqueta="Habilitar la API de clientes (sólo lectura) para este proyecto" defecto={p.apiClientesHabilitada} />
          <div className="flex justify-end">
            <BotonEnviar>Guardar</BotonEnviar>
          </div>
        </FormAccion>
        <dl className="mt-4 grid gap-3 border-t border-k-border pt-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-k-dim">Usuarios del portal (empresa)</dt>
            <dd className="num">{usuariosPortal}</dd>
          </div>
          <div>
            <dt className="text-xs text-k-dim">Ingresos SSO últimos 30 días</dt>
            <dd className="num">{usosSso}</dd>
          </div>
          <div>
            <dt className="text-xs text-k-dim">Último uso de la API</dt>
            <dd>{p.apiClientesUltimoUso ? formatFechaHora(p.apiClientesUltimoUso) : "Nunca"}</dd>
          </div>
        </dl>
      </Seccion>

      <Seccion titulo="Clave secreta del proyecto">
        <p className="text-sm text-k-muted">
          El sistema del cliente firma los pases SSO y los tokens de API con esta clave (HS256). Se guarda cifrada y cada vez que se revela queda registrado en la auditoría.
        </p>
        <p className="mt-2 text-xs text-k-dim">
          ID del proyecto (claim <code>iss</code>): <code className="text-k-text">{p.id}</code>
          <br />
          Última rotación: {p.secretoRotadoAt ? `${formatFechaHora(p.secretoRotadoAt)}${rotadoPor ? ` por ${rotadoPor.nombre}` : ""}` : "—"}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <AbrirDialogo boton="Revelar clave" titulo="Clave secreta" className="btn-secondary btn-sm">
            <FormAccion action={revelarClave} mostrarExito={false}>
              <input type="hidden" name="id" value={p.id} />
              <p className="text-sm text-k-muted">Compartila sólo por un canal seguro con quien administra el sistema del cliente.</p>
              <DatoDevuelto clave="secreto" etiqueta="Clave secreta" secreto />
              <div className="flex justify-end">
                <BotonEnviar>Mostrar</BotonEnviar>
              </div>
            </FormAccion>
          </AbrirDialogo>
          <AbrirDialogo boton="Rotar clave" titulo="Rotar clave secreta" className="btn-danger btn-sm">
            <FormAccion action={rotarClave}>
              <input type="hidden" name="id" value={p.id} />
              <p className="text-sm text-k-muted">Se genera una clave nueva. Los pases y tokens firmados con la anterior dejan de funcionar de inmediato.</p>
              <DatoDevuelto clave="secreto" etiqueta="Nueva clave (copiala ahora)" secreto />
              <div className="flex justify-end">
                <BotonEnviar>Rotar ahora</BotonEnviar>
              </div>
            </FormAccion>
          </AbrirDialogo>
        </div>
      </Seccion>

      <Seccion titulo="Ingreso por SSO al portal">
        <div className="space-y-3 text-sm text-k-muted">
          <p>
            Desde el panel de administración de su sistema, el cliente genera un pase de un solo uso y redirige al usuario a <code className="text-k-text">{base}/sso?token=…</code>. Sólo se aceptan perfiles administradores; el pase vence en
            como máximo {MAX_VIDA_SSO_SEG} segundos y no puede reutilizarse.
          </p>
          <Codigo>{`// Node.js (jose) — en el servidor del cliente
import { SignJWT } from "jose";
const token = await new SignJWT({ email: usuario.email, name: usuario.nombre, role: "admin" })
  .setProtectedHeader({ alg: "HS256" })
  .setIssuer("${p.id}")         // ID del proyecto en Kodra
  .setAudience("${AUD_SSO}")
  .setSubject(String(usuario.id))
  .setJti(crypto.randomUUID())       // un solo uso
  .setIssuedAt()
  .setExpirationTime("60s")          // máximo ${MAX_VIDA_SSO_SEG} s
  .sign(new TextEncoder().encode(process.env.KODRA_SECRETO));
res.redirect("${base}/sso?token=" + token);`}</Codigo>
        </div>
        <div className="mt-3">
          <AbrirDialogo boton="Generar pase de prueba" titulo="Pase SSO de prueba" className="btn-secondary btn-sm">
            <FormAccion action={generarPasePrueba}>
              <input type="hidden" name="id" value={p.id} />
              <Campo nombre="email" etiqueta="Email del usuario de prueba" tipo="email" requerido />
              <Campo nombre="nombre" etiqueta="Nombre" requerido defecto="Usuario de prueba" />
              <DatoDevuelto clave="enlace" etiqueta="Enlace de ingreso (60 s, un solo uso)" enlace />
              <div className="flex justify-end">
                <BotonEnviar>Generar</BotonEnviar>
              </div>
            </FormAccion>
          </AbrirDialogo>
        </div>
      </Seccion>

      <Seccion titulo="API de clientes (sólo lectura)">
        <div className="space-y-3 text-sm text-k-muted">
          <p>
            El sistema del cliente consulta su información (resumen de cuenta, proyectos, cobros, pagos, planes y presupuestos) con un token firmado con la misma clave, audiencia <code className="text-k-text">{AUD_API}</code> y vigencia máxima de{" "}
            {MAX_VIDA_API_SEG / 60} minutos. Un pase SSO no sirve como token de API ni viceversa.
          </p>
          <Codigo>{`GET ${base}/api/clientes/v1/resumen
GET ${base}/api/clientes/v1/proyectos
GET ${base}/api/clientes/v1/cobros?estado=pendientes
GET ${base}/api/clientes/v1/pagos?desde=2026-01-01&hasta=2026-12-31
GET ${base}/api/clientes/v1/planes
GET ${base}/api/clientes/v1/presupuestos
Especificación OpenAPI: ${base}/api/clientes/v1/openapi.json
Authorization: Bearer <token>   // iss=${p.id}, aud=${AUD_API}, role=admin, exp−iat ≤ ${MAX_VIDA_API_SEG}`}</Codigo>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <AbrirDialogo boton="Generar token de prueba" titulo="Token de API de prueba" className="btn-secondary btn-sm">
            <FormAccion action={generarTokenApiPrueba} mostrarExito={false}>
              <input type="hidden" name="id" value={p.id} />
              <DatoDevuelto clave="token" etiqueta="Token (válido 10 minutos)" secreto />
              <div className="flex justify-end">
                <BotonEnviar>Generar</BotonEnviar>
              </div>
            </FormAccion>
          </AbrirDialogo>
          <AbrirDialogo boton="Probador de tokens" titulo="Probar un token" className="btn-secondary btn-sm" ancho="max-w-xl">
            <FormAccion action={probarToken}>
              <input type="hidden" name="id" value={p.id} />
              <div>
                <label className="label" htmlFor="pt-aud">
                  Tipo de token
                </label>
                <select id="pt-aud" name="audiencia" className="input" defaultValue={AUD_API}>
                  <option value={AUD_API}>API de clientes ({AUD_API})</option>
                  <option value={AUD_SSO}>Pase SSO ({AUD_SSO})</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="pt-token">
                  Token generado por el sistema del cliente
                </label>
                <textarea id="pt-token" name="token" className="input font-mono text-xs" rows={4} required />
              </div>
              <Diagnostico clave="diagnostico" />
              <div className="flex justify-end">
                <BotonEnviar pendiente="Verificando…">Verificar</BotonEnviar>
              </div>
            </FormAccion>
          </AbrirDialogo>
        </div>
      </Seccion>
      {!p.ssoHabilitado && !p.apiClientesHabilitada && (
        <p className="text-xs text-k-dim">SSO y API están deshabilitados: el cliente sólo puede ingresar al portal con usuario y contraseña.</p>
      )}
    </div>
  );
}
