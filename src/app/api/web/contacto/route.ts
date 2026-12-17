import { z } from "zod";
import "@/lib/zodEs";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { ipDeRequest } from "@/lib/request";
import { consumirRateLimit } from "@/lib/rateLimit";
import { auditar } from "@/lib/auditoria";
import { emailsSocios, enviarEmail, escapeHtml, plantillaHtml } from "@/lib/email";
import { hashIp, validarSello } from "@/modules/web/antispam";

const zContacto = z.object({
  nombre: z.string().trim().min(2, "Ingresá tu nombre").max(120),
  email: z.string().trim().toLowerCase().email("Email inválido").max(200),
  telefono: z.string().trim().max(40).optional().or(z.literal("")),
  empresa: z.string().trim().max(150).optional().or(z.literal("")),
  mensaje: z.string().trim().min(10, "Contanos un poco más (mínimo 10 caracteres)").max(4000),
  sitio_web: z.string().optional(), // campo trampa: debe venir vacío
  sello: z.string().optional(),
});

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** RF-WEB-05: formulario de contacto público con anti-spam y límite por IP. */
export async function POST(req: Request) {
  const ip = ipDeRequest(req);
  const ipH = hashIp(ip);
  const [hora, dia] = await Promise.all([consumirRateLimit(`contacto:h:${ipH}`, 5, 3600), consumirRateLimit(`contacto:d:${ipH}`, 15, 86400)]);
  if (!hora.ok || !dia.ok) return json({ ok: false, error: "Recibimos varias consultas desde tu conexión. Probá de nuevo más tarde o escribinos por email." }, 429);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "Solicitud inválida." }, 400);
  }
  const r = zContacto.safeParse(body);
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[i.path.join(".")] = i.message;
    return json({ ok: false, error: "Revisá los campos marcados.", campos }, 400);
  }
  const d = r.data;
  const sello = validarSello(d.sello);
  // Bots: campo trampa completo o envío instantáneo → respuesta "exitosa" sin guardar.
  if (d.sitio_web || sello === "rapido") return json({ ok: true });
  if (sello !== "ok") return json({ ok: false, error: "El formulario expiró. Recargá la página e intentá de nuevo." }, 400);
  const enlaces = (d.mensaje.match(/https?:\/\//g) ?? []).length;
  if (enlaces > 3) return json({ ok: false, error: "El mensaje contiene demasiados enlaces." }, 400);

  const lead = await prisma.lead.create({
    data: {
      nombre: d.nombre,
      email: d.email,
      telefono: d.telefono || null,
      empresa: d.empresa || null,
      mensaje: d.mensaje,
      ipHash: ipH,
      userAgent: (req.headers.get("user-agent") ?? "").slice(0, 300),
    },
  });
  await auditar({ tipo: "PUBLICO", id: null, nombre: `Sitio web · ${d.nombre}` }, "lead.crear", "Lead", lead.id, { email: d.email });
  await enviarEmail(
    await emailsSocios(),
    `Nueva consulta desde la web: ${d.nombre}`,
    plantillaHtml(
      "Nueva consulta desde el sitio",
      `<b>${escapeHtml(d.nombre)}</b> &lt;${escapeHtml(d.email)}&gt;${d.empresa ? ` · ${escapeHtml(d.empresa)}` : ""}${d.telefono ? ` · ${escapeHtml(d.telefono)}` : ""}<br/><br/>${escapeHtml(d.mensaje).replace(/\n/g, "<br/>")}<br/><br/><a style="color:#1CE09A" href="${env.appUrl}/web/leads">Ver en la bandeja de leads</a>`
    ),
    "lead.nuevo"
  );
  return json({ ok: true });
}
