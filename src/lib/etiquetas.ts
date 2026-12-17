/** Etiquetas en español y estilos de estado para todas las enumeraciones. */
export const ESTADO_CLIENTE = { POTENCIAL: "Potencial", ACTIVO: "Activo", INACTIVO: "Inactivo" } as const;
export const TIPO_PROYECTO = {
  SITIO_WEB: "Sitio web",
  TIENDA: "Tienda online",
  APP_MOVIL: "App móvil",
  SISTEMA_A_MEDIDA: "Sistema a medida",
  LANDING: "Landing page",
  API_INTEGRACION: "API / Integración",
  OTRO: "Otro",
} as const;
export const ESTADO_PROYECTO = {
  PROPUESTA: "Propuesta",
  EN_DESARROLLO: "En desarrollo",
  ENTREGADO: "Entregado",
  EN_MANTENIMIENTO: "En mantenimiento",
  CERRADO: "Cerrado",
} as const;
export const TIPO_COBRO = {
  DESARROLLO_INICIAL: "Desarrollo inicial",
  MENSUALIDAD: "Mensualidad",
  FUNCIONALIDAD_EXTRA: "Funcionalidad extra",
  COSTOS_SERVICIOS: "Costos de servicios",
  RENOVACION: "Renovación",
  OTRO: "Otro",
} as const;
export const ESTADO_COBRO = { PENDIENTE: "Pendiente", PARCIAL: "Parcial", PAGADO: "Pagado", ANULADO: "Anulado" } as const;
export const MEDIO_PAGO = {
  TRANSFERENCIA: "Transferencia",
  EFECTIVO: "Efectivo",
  BILLETERA_VIRTUAL: "Billetera virtual",
  CRIPTO: "Cripto",
  OTRO: "Otro",
} as const;
export const ESTADO_CAMBIO = {
  PEDIDO: "Pedido",
  PRESUPUESTADO: "Presupuestado",
  APROBADO: "Aprobado",
  RECHAZADO: "Rechazado",
  ENTREGADO: "Entregado",
} as const;
export const CATEGORIA_COSTO = { HOSTING: "Hosting dedicado", API_EXTERNA: "API externa", MODELO_IA: "Modelo de IA", MENSAJERIA: "Mensajería", OTRO: "Otro" } as const;
export const TIPO_RENOVACION = { DOMINIO: "Dominio", HOSTING: "Hosting", SSL: "Certificado SSL", LICENCIA: "Licencia", OTRO: "Otro" } as const;
export const TIPO_ENLACE = {
  PRODUCCION: "Producción",
  STAGING: "Pruebas / staging",
  REPOSITORIO: "Repositorio Git",
  HOSTING: "Hosting / servidor",
  DISENO: "Diseño",
  DOCUMENTACION: "Documentación",
  ANALITICA: "Analítica",
  OTRO: "Otros",
} as const;
export const ESTADO_MONITOR = { EN_LINEA: "En línea", CAIDO: "Caído", SIN_DATOS: "Sin datos" } as const;
export const ESTADO_LEAD = { NUEVA: "Nueva", CONTACTADA: "Contactada", GANADA: "Ganada", ARCHIVADA: "Archivada" } as const;
export const TIPO_BITACORA = {
  ESTADO: "Estado",
  COBRO: "Cobro",
  PAGO: "Pago",
  PRESUPUESTO: "Presupuesto",
  RENOVACION: "Renovación",
  CAIDA: "Caída",
  RESTABLECIDO: "Restablecido",
  COSTO: "Costo",
  PLAN: "Plan",
  CHECKLIST: "Checklist",
  SSO: "SSO / API",
  NOTA: "Nota",
  SISTEMA: "Sistema",
} as const;

export function claseEstadoCobro(e: string, vencido = false) {
  if (e === "PAGADO") return "badge-ok";
  if (e === "ANULADO") return "badge-mute";
  if (vencido) return "badge-danger";
  if (e === "PARCIAL") return "badge-warn";
  return "badge-info";
}

export function claseEstadoProyecto(e: string) {
  return (
    {
      PROPUESTA: "badge-info",
      EN_DESARROLLO: "badge-warn",
      ENTREGADO: "badge-ok",
      EN_MANTENIMIENTO: "badge-ok",
      CERRADO: "badge-mute",
    } as Record<string, string>
  )[e] ?? "badge-mute";
}

export function opciones<T extends Record<string, string>>(m: T) {
  return Object.entries(m).map(([valor, texto]) => ({ valor, texto }));
}
