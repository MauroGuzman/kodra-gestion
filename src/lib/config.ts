/**
 * Configuración persistida en la tabla Configuracion (clave → JSON), con valores
 * por defecto tipados. Se edita desde Panel › Configuración.
 */
import { prisma, type Tx } from "./db";

export const CONFIG_DEFAULTS = {
  sociedad: {
    nombre: "Kodra",
    razonSocial: "Kodra · Estudio de desarrollo de software",
    cuit: "",
    domicilio: "San Miguel de Tucumán, Argentina",
    monedaLocal: "ARS" as const,
  },
  cotizacion: {
    casa: "oficial", // oficial | blue | bolsa | contadoconliqui | tarjeta | mayorista
    valor: "venta" as "compra" | "venta",
  },
  planes: {
    revisarCadaMeses: 6,
    diasAnticipacion: 10, // generar mensualidades que vencen dentro de N días
  },
  alertas: {
    diasPorVencer: 7,
    diasRenovacion: 30,
  },
  monitoreo: {
    umbralFallos: 3,
    timeoutSeg: 15,
    diasAlertaSsl: 15,
  },
  seguridad: {
    maxIntentos: 5,
    ventanaMinutos: 15,
    bloqueoMinutos: 15,
  },
  whatsapp: {
    plantillaRecordatorio:
      "Hola {cliente}! Te recordamos desde Kodra que el cobro \"{concepto}\" del proyecto {proyecto} por {monto} vence el {vencimiento}. ¡Gracias!",
    plantillaRecibo:
      "Hola {cliente}! Te compartimos el recibo N° {numero} de Kodra por {monto}. Podés descargarlo desde tu portal: {enlace}",
  },
  web: {
    titulo: "Kodra",
    eslogan: "Software a medida que impulsa tu negocio",
    subtitulo: "Somos un estudio de desarrollo que diseña, construye y mantiene sitios, tiendas, apps y sistemas a medida.",
    quienesSomos:
      "Kodra es un estudio de desarrollo de software fundado por tres socios. Acompañamos a empresas y emprendedores desde la idea hasta la puesta en producción, y después cuidamos que todo siga funcionando.",
    email: "hola@kodra.com",
    telefono: "",
    whatsapp: "",
    ubicacion: "Tucumán, Argentina",
    instagram: "",
    linkedin: "",
    github: "",
    x: "",
  },
} as const;

type Defaults = typeof CONFIG_DEFAULTS;
export type ClaveConfig = keyof Defaults;
type Widen<T> = T extends string ? string : T extends number ? number : T extends boolean ? boolean : { -readonly [K in keyof T]: Widen<T[K]> };
export type ValorConfig<K extends ClaveConfig> = Widen<Defaults[K]>;

export async function getConfig<K extends ClaveConfig>(clave: K, tx: Tx = prisma): Promise<ValorConfig<K>> {
  const row = await tx.configuracion.findUnique({ where: { clave } });
  const base = CONFIG_DEFAULTS[clave] as unknown as Record<string, unknown>;
  const val = (row?.valor ?? {}) as Record<string, unknown>;
  return { ...base, ...val } as ValorConfig<K>;
}

export async function setConfig<K extends ClaveConfig>(clave: K, valor: Partial<ValorConfig<K>>, userId: string | null, tx: Tx = prisma) {
  const actual = await getConfig(clave, tx);
  const nuevo = { ...actual, ...valor };
  await tx.configuracion.upsert({
    where: { clave },
    create: { clave, valor: nuevo as object, updatedById: userId },
    update: { valor: nuevo as object, updatedById: userId },
  });
  return nuevo;
}
