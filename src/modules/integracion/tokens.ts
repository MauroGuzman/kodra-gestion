/**
 * Tokens firmados por el servidor del cliente con la clave secreta del proyecto
 * (HS256). Dos audiencias distintas e incompatibles entre sí:
 *   - "kodra-sso"           → pase de un solo uso hacia el portal (RF-SSO-01..04)
 *   - "kodra-api-clientes"  → acceso de sólo lectura a la API de clientes (RF-API-01..04)
 * Claims obligatorios: iss = ID del proyecto, aud, iat, exp (+ sub/jti/email/rol para SSO).
 */
import { SignJWT, decodeJwt, errors, jwtVerify, type JWTPayload } from "jose";
import { prisma } from "@/lib/db";
import { descifrar } from "@/lib/cripto";

export const AUD_SSO = "kodra-sso";
export const AUD_API = "kodra-api-clientes";
export const MAX_VIDA_SSO_SEG = 120; // pase de vencimiento corto
export const MAX_VIDA_API_SEG = 600; // 10 minutos
const TOLERANCIA_SEG = 30;

export type Audiencia = typeof AUD_SSO | typeof AUD_API;

export class ErrorToken extends Error {
  constructor(
    public codigo: string,
    mensaje: string,
    public status = 401
  ) {
    super(mensaje);
  }
}

export type TokenValido = {
  proyecto: { id: string; nombre: string; clienteId: string; ssoAutoCrearUsuario: boolean };
  payload: JWTPayload & { email?: string; name?: string; nombre?: string; role?: string; rol?: string };
};

function clave(secreto: string) {
  return new TextEncoder().encode(secreto);
}

/** Verifica firma, audiencia, emisor y vigencia. No consume el jti (eso lo hace quien canjea). */
export async function verificarToken(token: string, aud: Audiencia): Promise<TokenValido> {
  if (!token || token.split(".").length !== 3) throw new ErrorToken("formato", "El token no tiene formato JWT (header.payload.firma).");
  let pre: JWTPayload;
  try {
    pre = decodeJwt(token);
  } catch {
    throw new ErrorToken("formato", "No se pudo decodificar el token.");
  }
  if (!pre.iss) throw new ErrorToken("iss", "Falta el claim \"iss\" con el ID del proyecto.");
  const p = await prisma.proyecto.findUnique({
    where: { id: String(pre.iss) },
    select: { id: true, nombre: true, clienteId: true, secretoEnc: true, ssoHabilitado: true, ssoAutoCrearUsuario: true, apiClientesHabilitada: true, estado: true },
  });
  if (!p || !p.secretoEnc) throw new ErrorToken("proyecto", "El proyecto indicado en \"iss\" no existe.");
  if (aud === AUD_SSO && !p.ssoHabilitado) throw new ErrorToken("deshabilitado", "El acceso SSO no está habilitado para este proyecto.", 403);
  if (aud === AUD_API && !p.apiClientesHabilitada) throw new ErrorToken("deshabilitado", "La API de clientes no está habilitada para este proyecto.", 403);
  if (p.estado === "CERRADO") throw new ErrorToken("deshabilitado", "El proyecto está cerrado.", 403);

  let payload: JWTPayload;
  try {
    const r = await jwtVerify(token, clave(descifrar(p.secretoEnc)), { algorithms: ["HS256"], audience: aud, issuer: p.id, clockTolerance: TOLERANCIA_SEG, requiredClaims: ["iat", "exp"] });
    payload = r.payload;
  } catch (e) {
    if (e instanceof errors.JWTExpired) throw new ErrorToken("expirado", "El token está vencido.");
    if (e instanceof errors.JWSSignatureVerificationFailed) throw new ErrorToken("firma", "Firma inválida: el token no fue firmado con la clave secreta vigente del proyecto.");
    if (e instanceof errors.JOSEAlgNotAllowed) throw new ErrorToken("alg", "Algoritmo no permitido: usá HS256.");
    if (e instanceof errors.JWTClaimValidationFailed) {
      if (e.claim === "aud") throw new ErrorToken("aud", `Audiencia inválida: se esperaba "${aud}".`);
      throw new ErrorToken(e.claim, `Claim inválido o faltante: "${e.claim}".`);
    }
    throw new ErrorToken("invalido", "Token inválido.");
  }
  const vida = (payload.exp ?? 0) - (payload.iat ?? 0);
  const max = aud === AUD_SSO ? MAX_VIDA_SSO_SEG : MAX_VIDA_API_SEG;
  if (vida <= 0 || vida > max) throw new ErrorToken("vida", `La vigencia (exp − iat) debe ser de 1 a ${max} segundos; el token declara ${vida}.`);
  if ((payload.iat ?? 0) > Math.floor(Date.now() / 1000) + TOLERANCIA_SEG) throw new ErrorToken("iat", "El \"iat\" está en el futuro: revisá el reloj del servidor.");
  if (aud === AUD_SSO) {
    if (!payload.jti || String(payload.jti).length < 8) throw new ErrorToken("jti", "Falta \"jti\" (identificador único de al menos 8 caracteres).");
    if (!payload.sub) throw new ErrorToken("sub", "Falta \"sub\" (ID del usuario en el sistema del cliente).");
    const email = (payload as { email?: unknown }).email;
    if (typeof email !== "string" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ErrorToken("email", "Falta \"email\" o no es válido.");
  }
  // RF-SSO-02 / RF-API-02: sólo perfiles administradores del sistema del cliente.
  const rol = String((payload as { role?: unknown }).role ?? (payload as { rol?: unknown }).rol ?? "").toLowerCase();
  if (!["admin", "administrador", "owner"].includes(rol)) throw new ErrorToken("rol", 'Sólo perfiles administradores del sistema del cliente (claim "role": "admin").', 403);
  return { proyecto: { id: p.id, nombre: p.nombre, clienteId: p.clienteId, ssoAutoCrearUsuario: p.ssoAutoCrearUsuario }, payload: payload as TokenValido["payload"] };
}

/** Consume el jti de un pase SSO (un solo uso). Lanza si ya fue usado. */
export async function consumirJti(proyectoId: string, jti: string, exp: number) {
  try {
    await prisma.ssoTokenUso.create({ data: { jti: `${proyectoId}:${jti}`.slice(0, 190), proyectoId, audiencia: AUD_SSO, expiraAt: new Date(exp * 1000) } });
  } catch {
    throw new ErrorToken("reutilizado", "Este pase ya fue utilizado. Generá uno nuevo desde tu sistema.");
  }
  await prisma.ssoTokenUso.deleteMany({ where: { expiraAt: { lt: new Date(Date.now() - 3600_000) } } });
}

/** Firma un token de prueba con la clave del proyecto (herramienta del panel). */
export async function firmarPrueba(proyectoId: string, secretoEnc: string, aud: Audiencia, extra: Record<string, unknown> = {}) {
  const vida = aud === AUD_SSO ? 60 : MAX_VIDA_API_SEG;
  return new SignJWT(extra)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(proyectoId)
    .setAudience(aud)
    .setIssuedAt()
    .setExpirationTime(`${vida}s`)
    .setJti(crypto.randomUUID())
    .sign(clave(descifrar(secretoEnc)));
}
