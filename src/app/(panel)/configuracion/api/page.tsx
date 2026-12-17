import type { Metadata } from "next";
import { requiereSocio } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { Seccion, TablaWrap } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, Campo, CampoSelect, FormAccion } from "@/components/ui/Form";
import { DatoDevuelto } from "@/components/ui/DatoDevuelto";
import { formatFechaHora } from "@/lib/fechas";
import { nuevaApiKey, revocarKey } from "./acciones";

export const metadata: Metadata = { title: "API de finanzas" };

export default async function ApiFinanzasPage() {
  await requiereSocio();
  const keys = await prisma.apiKeyFinanzas.findMany({ orderBy: [{ revocadaAt: "asc" }, { createdAt: "desc" }] });
  const usuarios = new Map((await prisma.user.findMany({ where: { id: { in: keys.flatMap((k) => [k.creadaPorId, k.revocadaPorId].filter((x): x is string => !!x)) } }, select: { id: true, nombre: true } })).map((u) => [u.id, u.nombre]));
  const base = `${env.appUrl}/api/finanzas/v1`;
  return (
    <div className="space-y-5">
      <Seccion
        titulo="API Keys"
        acciones={
          <AbrirDialogo boton="+ Nueva API Key" titulo="Nueva API Key" className="btn-secondary btn-sm">
            <FormAccion action={nuevaApiKey}>
              <Campo nombre="nombre" etiqueta="Nombre" requerido placeholder="Planilla de control, integración contable…" />
              <CampoSelect
                nombre="permiso"
                etiqueta="Permiso"
                opciones={[
                  { valor: "LECTURA", texto: "Sólo lectura" },
                  { valor: "LECTURA_ESCRITURA", texto: "Lectura y escritura" },
                ]}
              />
              <DatoDevuelto clave="secreto" etiqueta="Secreto de la API Key (se muestra una única vez)" secreto />
              <div className="flex justify-end">
                <BotonEnviar>Crear</BotonEnviar>
              </div>
            </FormAccion>
          </AbrirDialogo>
        }
      >
        <p className="mb-3 text-sm text-k-muted">Kodra guarda sólo el hash SHA-256 de cada clave. Si se pierde, revocala y creá otra. Las claves de esta API no sirven en la API de clientes ni en el SSO.</p>
        {keys.length === 0 ? (
          <p className="text-sm text-k-muted">Sin API Keys.</p>
        ) : (
          <TablaWrap>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Prefijo</th>
                  <th>Permiso</th>
                  <th>Creada</th>
                  <th>Último uso</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k.id} className={k.revocadaAt ? "opacity-60" : ""}>
                    <td className="font-medium">{k.nombre}</td>
                    <td>
                      <code className="text-xs">kodra_fin_{k.prefijo}_…</code>
                    </td>
                    <td>{k.permiso === "LECTURA" ? "Lectura" : "Lectura y escritura"}</td>
                    <td className="text-xs">
                      {formatFechaHora(k.createdAt)}
                      <span className="block text-k-dim">{usuarios.get(k.creadaPorId) ?? "—"}</span>
                    </td>
                    <td className="text-xs">{k.ultimoUso ? formatFechaHora(k.ultimoUso) : "Nunca"}</td>
                    <td>{k.revocadaAt ? <span className="badge-danger" title={`Por ${usuarios.get(k.revocadaPorId ?? "") ?? "—"} el ${formatFechaHora(k.revocadaAt)}`}>Revocada</span> : <span className="badge-ok">Activa</span>}</td>
                    <td className="text-right">
                      {!k.revocadaAt && (
                        <BotonConfirmar action={revocarKey} campos={{ id: k.id }} titulo="Revocar API Key" mensaje={`Las integraciones que usen "${k.nombre}" dejarán de funcionar de inmediato. Esta acción no se puede deshacer.`} textoConfirmar="Revocar">
                          Revocar
                        </BotonConfirmar>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TablaWrap>
        )}
      </Seccion>
      <Seccion titulo="Documentación">
        <div className="space-y-3 text-sm text-k-muted">
          <p>
            Especificación OpenAPI (importable en Postman, Insomnia o Bruno):{" "}
            <a href="/api/finanzas/v1/openapi.json" target="_blank" className="link">
              {base}/openapi.json
            </a>{" "}
            · API de clientes:{" "}
            <a href="/api/clientes/v1/openapi.json" target="_blank" className="link">
              openapi.json
            </a>
          </p>
          <pre className="overflow-x-auto rounded-lg border border-k-border bg-k-bg2 p-3 font-mono text-[11px] leading-relaxed">{`# Resumen del mes (calendario: día 1 al último día)
curl -H "Authorization: Bearer kodra_fin_…" "${base}/resumen?mes=2026-03"

# Movimientos de un rango (máximo 366 días) con filtros
curl -H "Authorization: Bearer kodra_fin_…" "${base}/movimientos?desde=2026-01-01&hasta=2026-06-30&tipo=SALIDA&socio=2"

# Alta idempotente (requiere permiso de escritura)
curl -X POST -H "Authorization: Bearer kodra_fin_…" -H "Content-Type: application/json" \\
  -d '{"tipo":"SALIDA","estado":"REALIZADO","fecha":"2026-03-05","monto":"25.00","moneda":"USD",
       "descripcion":"Claude Pro","categoria":"IA","socio":1,"idExterno":"factura-123"}' \\
  "${base}/movimientos"

# Liquidación mensual entre socios
curl -H "Authorization: Bearer kodra_fin_…" "${base}/liquidacion?mes=2026-03"`}</pre>
          <p className="text-xs text-k-dim">Límite: 120 solicitudes por minuto por API Key (encabezados X-RateLimit-*). Errores en JSON con código y mensaje descriptivo.</p>
        </div>
      </Seccion>
    </div>
  );
}
