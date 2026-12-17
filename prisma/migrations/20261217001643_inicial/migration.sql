-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('SOCIO', 'COLABORADOR', 'CLIENTE');

-- CreateEnum
CREATE TYPE "Superficie" AS ENUM ('PANEL', 'PORTAL');

-- CreateEnum
CREATE TYPE "Moneda" AS ENUM ('ARS', 'USD');

-- CreateEnum
CREATE TYPE "EstadoCliente" AS ENUM ('POTENCIAL', 'ACTIVO', 'INACTIVO');

-- CreateEnum
CREATE TYPE "TipoProyecto" AS ENUM ('SITIO_WEB', 'TIENDA', 'APP_MOVIL', 'SISTEMA_A_MEDIDA', 'LANDING', 'API_INTEGRACION', 'OTRO');

-- CreateEnum
CREATE TYPE "EstadoProyecto" AS ENUM ('PROPUESTA', 'EN_DESARROLLO', 'ENTREGADO', 'EN_MANTENIMIENTO', 'CERRADO');

-- CreateEnum
CREATE TYPE "OrigenLogo" AS ENUM ('MANUAL', 'FAVICON');

-- CreateEnum
CREATE TYPE "TipoBitacora" AS ENUM ('ESTADO', 'COBRO', 'PAGO', 'PRESUPUESTO', 'RENOVACION', 'CAIDA', 'RESTABLECIDO', 'COSTO', 'PLAN', 'CHECKLIST', 'SSO', 'NOTA', 'SISTEMA');

-- CreateEnum
CREATE TYPE "TipoEnlace" AS ENUM ('PRODUCCION', 'STAGING', 'REPOSITORIO', 'HOSTING', 'DISENO', 'DOCUMENTACION', 'ANALITICA', 'OTRO');

-- CreateEnum
CREATE TYPE "TipoCobro" AS ENUM ('DESARROLLO_INICIAL', 'MENSUALIDAD', 'FUNCIONALIDAD_EXTRA', 'COSTOS_SERVICIOS', 'RENOVACION', 'OTRO');

-- CreateEnum
CREATE TYPE "EstadoCobro" AS ENUM ('PENDIENTE', 'PARCIAL', 'PAGADO', 'ANULADO');

-- CreateEnum
CREATE TYPE "MedioPago" AS ENUM ('TRANSFERENCIA', 'EFECTIVO', 'BILLETERA_VIRTUAL', 'CRIPTO', 'OTRO');

-- CreateEnum
CREATE TYPE "TipoCuenta" AS ENUM ('CAJA_COMUN', 'SOCIO');

-- CreateEnum
CREATE TYPE "TipoDocumento" AS ENUM ('RECIBO_COBRO', 'COMPROBANTE_PAGO');

-- CreateEnum
CREATE TYPE "FuenteCotizacion" AS ENUM ('AUTOMATICA', 'MANUAL');

-- CreateEnum
CREATE TYPE "EstadoCambio" AS ENUM ('PEDIDO', 'PRESUPUESTADO', 'APROBADO', 'RECHAZADO', 'ENTREGADO');

-- CreateEnum
CREATE TYPE "OrigenCambio" AS ENUM ('PANEL', 'PORTAL');

-- CreateEnum
CREATE TYPE "ModalidadCosto" AS ENUM ('FIJO', 'VARIABLE');

-- CreateEnum
CREATE TYPE "CategoriaCosto" AS ENUM ('HOSTING', 'API_EXTERNA', 'MODELO_IA', 'MENSAJERIA', 'OTRO');

-- CreateEnum
CREATE TYPE "TipoRenovacion" AS ENUM ('DOMINIO', 'HOSTING', 'SSL', 'LICENCIA', 'OTRO');

-- CreateEnum
CREATE TYPE "EstadoMonitor" AS ENUM ('EN_LINEA', 'CAIDO', 'SIN_DATOS');

-- CreateEnum
CREATE TYPE "FaseChecklist" AS ENUM ('INICIO', 'ENTREGA');

-- CreateEnum
CREATE TYPE "TipoMovimiento" AS ENUM ('ENTRADA', 'SALIDA');

-- CreateEnum
CREATE TYPE "EstadoMovimiento" AS ENUM ('REALIZADO', 'FUTURO');

-- CreateEnum
CREATE TYPE "TipoMovSocio" AS ENUM ('RETIRO', 'TRANSFERENCIA');

-- CreateEnum
CREATE TYPE "PermisoApiKey" AS ENUM ('LECTURA', 'LECTURA_ESCRITURA');

-- CreateEnum
CREATE TYPE "EstadoLead" AS ENUM ('NUEVA', 'CONTACTADA', 'GANADA', 'ARCHIVADA');

-- CreateEnum
CREATE TYPE "PropositoToken" AS ENUM ('ACTIVACION', 'RESTABLECER');

-- CreateEnum
CREATE TYPE "ActorTipo" AS ENUM ('USUARIO', 'SISTEMA', 'API_FINANZAS', 'SSO', 'PUBLICO');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "passwordHash" TEXT,
    "rol" "Rol" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "clienteId" TEXT,
    "esAdminCliente" BOOLEAN NOT NULL DEFAULT false,
    "creadoPorSso" BOOLEAN NOT NULL DEFAULT false,
    "totpSecretEnc" TEXT,
    "totpHabilitado" BOOLEAN NOT NULL DEFAULT false,
    "intentosFallidos" INTEGER NOT NULL DEFAULT 0,
    "bloqueadoHasta" TIMESTAMP(3),
    "ultimoAcceso" TIMESTAMP(3),
    "passwordCambiadaAt" TIMESTAMP(3),
    "color" TEXT NOT NULL DEFAULT '#10B981',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "superficie" "Superficie" NOT NULL,
    "pendiente2fa" BOOLEAN NOT NULL DEFAULT false,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiraAt" TIMESTAMP(3) NOT NULL,
    "ultimoUso" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginAttempt" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "ip" TEXT,
    "exito" BOOLEAN NOT NULL,
    "motivo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OneTimeToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "proposito" "PropositoToken" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiraAt" TIMESTAMP(3) NOT NULL,
    "usadoAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadoPorId" TEXT,

    CONSTRAINT "OneTimeToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "clave" TEXT NOT NULL,
    "ventanaInicio" TIMESTAMP(3) NOT NULL,
    "contador" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("clave")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorTipo" "ActorTipo" NOT NULL,
    "actorId" TEXT,
    "actorNombre" TEXT,
    "apiKeyId" TEXT,
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT,
    "proyectoId" TEXT,
    "datos" JSONB,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Configuracion" (
    "clave" TEXT NOT NULL,
    "valor" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "Configuracion_pkey" PRIMARY KEY ("clave")
);

-- CreateTable
CREATE TABLE "Secuencia" (
    "nombre" TEXT NOT NULL,
    "ultimo" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Secuencia_pkey" PRIMARY KEY ("nombre")
);

-- CreateTable
CREATE TABLE "Asset" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "tamano" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "datos" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadoPorId" TEXT,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Socio" (
    "id" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "userId" TEXT,
    "porcentaje" DECIMAL(7,4) NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "color" TEXT NOT NULL DEFAULT '#10B981',

    CONSTRAINT "Socio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cuenta" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" "TipoCuenta" NOT NULL,
    "socioId" TEXT,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "detalle" TEXT,

    CONSTRAINT "Cuenta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovimientoSocio" (
    "id" TEXT NOT NULL,
    "tipo" "TipoMovSocio" NOT NULL,
    "periodo" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "socioId" TEXT NOT NULL,
    "socioDestinoId" TEXT,
    "cuentaId" TEXT,
    "monto" DECIMAL(14,2) NOT NULL,
    "moneda" "Moneda" NOT NULL DEFAULT 'ARS',
    "cotizacion" DECIMAL(14,4),
    "montoLocal" DECIMAL(14,2) NOT NULL,
    "notas" TEXT,
    "creadoPorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MovimientoSocio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LiquidacionMensual" (
    "periodo" TEXT NOT NULL,
    "cerrada" BOOLEAN NOT NULL DEFAULT false,
    "cerradaAt" TIMESTAMP(3),
    "cerradaPorId" TEXT,
    "snapshot" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LiquidacionMensual_pkey" PRIMARY KEY ("periodo")
);

-- CreateTable
CREATE TABLE "Cliente" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "razonSocial" TEXT,
    "email" TEXT,
    "telefono" TEXT,
    "whatsapp" TEXT,
    "cuit" TEXT,
    "condicionIva" TEXT,
    "domicilioFiscal" TEXT,
    "notasInternas" TEXT,
    "estado" "EstadoCliente" NOT NULL DEFAULT 'POTENCIAL',
    "logoId" TEXT,
    "publicable" BOOLEAN NOT NULL DEFAULT false,
    "destacado" BOOLEAN NOT NULL DEFAULT false,
    "descripcionPublica" TEXT,
    "creadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Proyecto" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" "TipoProyecto" NOT NULL,
    "stack" TEXT[],
    "fechaInicio" DATE,
    "fechaEntrega" DATE,
    "montoDesarrollo" DECIMAL(14,2),
    "moneda" "Moneda" NOT NULL DEFAULT 'ARS',
    "estado" "EstadoProyecto" NOT NULL DEFAULT 'PROPUESTA',
    "ordenKanban" INTEGER NOT NULL DEFAULT 0,
    "socioReferenteId" TEXT,
    "color" TEXT NOT NULL DEFAULT '#10B981',
    "logoId" TEXT,
    "logoOrigen" "OrigenLogo",
    "notasInternas" TEXT,
    "publicable" BOOLEAN NOT NULL DEFAULT false,
    "destacado" BOOLEAN NOT NULL DEFAULT false,
    "descripcionPublica" TEXT,
    "urlPublica" TEXT,
    "secretoEnc" TEXT,
    "secretoRotadoAt" TIMESTAMP(3),
    "secretoRotadoPorId" TEXT,
    "ssoHabilitado" BOOLEAN NOT NULL DEFAULT false,
    "ssoAutoCrearUsuario" BOOLEAN NOT NULL DEFAULT true,
    "apiClientesHabilitada" BOOLEAN NOT NULL DEFAULT false,
    "apiClientesUltimoUso" TIMESTAMP(3),
    "creadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Proyecto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProyectoColaborador" (
    "proyectoId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "asignadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProyectoColaborador_pkey" PRIMARY KEY ("proyectoId","userId")
);

-- CreateTable
CREATE TABLE "BitacoraProyecto" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "tipo" "TipoBitacora" NOT NULL,
    "mensaje" TEXT NOT NULL,
    "datos" JSONB,
    "autorId" TEXT,
    "autorNombre" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BitacoraProyecto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Credencial" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "servicio" TEXT NOT NULL,
    "usuario" TEXT,
    "referencia" TEXT NOT NULL,
    "url" TEXT,
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Credencial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Enlace" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "tipo" "TipoEnlace" NOT NULL,
    "titulo" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "notas" TEXT,
    "faviconId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Enlace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cobro" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "tipo" "TipoCobro" NOT NULL,
    "descripcion" TEXT NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "fechaVencimiento" DATE NOT NULL,
    "estado" "EstadoCobro" NOT NULL DEFAULT 'PENDIENTE',
    "montoPagado" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "periodo" TEXT,
    "claveUnica" TEXT,
    "suscripcionId" TEXT,
    "renovacionId" TEXT,
    "anuladoAt" TIMESTAMP(3),
    "anuladoPorId" TEXT,
    "motivoAnulacion" TEXT,
    "creadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cobro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pago" (
    "id" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "medio" "MedioPago" NOT NULL,
    "cuentaId" TEXT NOT NULL,
    "notas" TEXT,
    "registradoPorId" TEXT NOT NULL,
    "anulado" BOOLEAN NOT NULL DEFAULT false,
    "anuladoAt" TIMESTAMP(3),
    "anuladoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pago_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PagoItem" (
    "id" TEXT NOT NULL,
    "pagoId" TEXT NOT NULL,
    "cobroId" TEXT NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "cotizacion" DECIMAL(14,4),
    "montoLocal" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "PagoItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Documento" (
    "id" TEXT NOT NULL,
    "tipo" "TipoDocumento" NOT NULL,
    "numero" INTEGER NOT NULL,
    "pagoId" TEXT,
    "emitidoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "emitidoPorId" TEXT,

    CONSTRAINT "Documento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentoCobro" (
    "documentoId" TEXT NOT NULL,
    "cobroId" TEXT NOT NULL,

    CONSTRAINT "DocumentoCobro_pkey" PRIMARY KEY ("documentoId","cobroId")
);

-- CreateTable
CREATE TABLE "Cotizacion" (
    "fecha" DATE NOT NULL,
    "compra" DECIMAL(14,4) NOT NULL,
    "venta" DECIMAL(14,4) NOT NULL,
    "casa" TEXT NOT NULL DEFAULT 'oficial',
    "fuente" "FuenteCotizacion" NOT NULL,
    "cargadaPorId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cotizacion_pkey" PRIMARY KEY ("fecha")
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "alcance" TEXT NOT NULL,
    "precio" DECIMAL(14,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Suscripcion" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "tarifa" DECIMAL(14,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "diaCobro" INTEGER NOT NULL,
    "fechaInicio" DATE NOT NULL,
    "fechaFin" DATE,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "ultimaRevision" DATE NOT NULL,
    "revisarCadaMeses" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Suscripcion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistorialTarifa" (
    "id" TEXT NOT NULL,
    "suscripcionId" TEXT NOT NULL,
    "tarifaAnterior" DECIMAL(14,2) NOT NULL,
    "tarifaNueva" DECIMAL(14,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "vigenteDesde" DATE NOT NULL,
    "motivo" TEXT,
    "usuarioId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HistorialTarifa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PedidoCambio" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "origen" "OrigenCambio" NOT NULL,
    "estado" "EstadoCambio" NOT NULL DEFAULT 'PEDIDO',
    "solicitadoPorId" TEXT,
    "monto" DECIMAL(14,2),
    "moneda" "Moneda",
    "plazoDias" INTEGER,
    "vencimientoCobroDias" INTEGER NOT NULL DEFAULT 10,
    "presupuestadoAt" TIMESTAMP(3),
    "presupuestadoPorId" TEXT,
    "respondidoAt" TIMESTAMP(3),
    "respondidoPorId" TEXT,
    "respuestaNota" TEXT,
    "entregadoAt" TIMESTAMP(3),
    "cobroId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PedidoCambio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostoServicio" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "proveedor" TEXT,
    "categoria" "CategoriaCosto" NOT NULL,
    "modalidad" "ModalidadCosto" NOT NULL,
    "montoFijo" DECIMAL(14,2),
    "moneda" "Moneda" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CostoServicio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsumoCosto" (
    "id" TEXT NOT NULL,
    "costoId" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "cobroId" TEXT,
    "cargadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsumoCosto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Renovacion" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "tipo" "TipoRenovacion" NOT NULL,
    "descripcion" TEXT NOT NULL,
    "proveedor" TEXT,
    "vencimiento" DATE NOT NULL,
    "costo" DECIMAL(14,2),
    "moneda" "Moneda" NOT NULL DEFAULT 'USD',
    "renovacionAutomatica" BOOLEAN NOT NULL DEFAULT false,
    "periodicidadMeses" INTEGER NOT NULL DEFAULT 12,
    "trasladarACliente" BOOLEAN NOT NULL DEFAULT true,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Renovacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RenovacionHistorial" (
    "id" TEXT NOT NULL,
    "renovacionId" TEXT NOT NULL,
    "vencimientoAnterior" DATE NOT NULL,
    "vencimientoNuevo" DATE NOT NULL,
    "cobroId" TEXT,
    "usuarioId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RenovacionHistorial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Monitor" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "intervaloMinutos" INTEGER NOT NULL DEFAULT 5,
    "textoEsperado" TEXT,
    "umbralFallos" INTEGER NOT NULL DEFAULT 3,
    "pausado" BOOLEAN NOT NULL DEFAULT false,
    "estado" "EstadoMonitor" NOT NULL DEFAULT 'SIN_DATOS',
    "fallosConsecutivos" INTEGER NOT NULL DEFAULT 0,
    "ultimoChequeo" TIMESTAMP(3),
    "proximoChequeo" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sslVenceAt" TIMESTAMP(3),
    "sslEmisor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Monitor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChequeoMonitor" (
    "id" TEXT NOT NULL,
    "monitorId" TEXT NOT NULL,
    "estado" "EstadoMonitor" NOT NULL,
    "httpStatus" INTEGER,
    "latenciaMs" INTEGER,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChequeoMonitor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncidenteMonitor" (
    "id" TEXT NOT NULL,
    "monitorId" TEXT NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "fin" TIMESTAMP(3),
    "duracionSeg" INTEGER,
    "causa" TEXT,
    "notificado" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "IncidenteMonitor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlantillaChecklist" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "fase" "FaseChecklist" NOT NULL,
    "porDefecto" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlantillaChecklist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlantillaChecklistItem" (
    "id" TEXT NOT NULL,
    "plantillaId" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,

    CONSTRAINT "PlantillaChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Checklist" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "fase" "FaseChecklist" NOT NULL,
    "plantillaId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Checklist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChecklistItem" (
    "id" TEXT NOT NULL,
    "checklistId" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "completado" BOOLEAN NOT NULL DEFAULT false,
    "completadoAt" TIMESTAMP(3),
    "completadoPorId" TEXT,

    CONSTRAINT "ChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tarea" (
    "id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "proyectoId" TEXT,
    "responsableId" TEXT NOT NULL,
    "fechaDesde" DATE NOT NULL,
    "fechaHasta" DATE NOT NULL,
    "horasDiarias" DECIMAL(4,2) NOT NULL,
    "horaInicio" TEXT,
    "incluyeFinDeSemana" BOOLEAN NOT NULL DEFAULT false,
    "notas" TEXT,
    "completada" BOOLEAN NOT NULL DEFAULT false,
    "completadaAt" TIMESTAMP(3),
    "creadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tarea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CategoriaFinanciera" (
    "id" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#94A3B8',
    "sistema" BOOLEAN NOT NULL DEFAULT false,
    "activa" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CategoriaFinanciera_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovimientoFinanciero" (
    "id" TEXT NOT NULL,
    "tipo" "TipoMovimiento" NOT NULL,
    "estado" "EstadoMovimiento" NOT NULL,
    "fecha" DATE NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "cotizacion" DECIMAL(14,4),
    "montoLocal" DECIMAL(14,2),
    "descripcion" TEXT NOT NULL,
    "categoriaId" TEXT NOT NULL,
    "centroCosto" TEXT,
    "proyectoId" TEXT,
    "cuentaId" TEXT NOT NULL,
    "medio" "MedioPago",
    "notas" TEXT,
    "recurrenciaId" TEXT,
    "idExterno" TEXT,
    "apiKeyId" TEXT,
    "creadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MovimientoFinanciero_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecurrenciaGasto" (
    "id" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "categoriaId" TEXT NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "cuentaId" TEXT NOT NULL,
    "proyectoId" TEXT,
    "diaMes" INTEGER NOT NULL,
    "desde" DATE NOT NULL,
    "meses" INTEGER NOT NULL,
    "creadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecurrenciaGasto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SsoTokenUso" (
    "jti" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "audiencia" TEXT NOT NULL,
    "usadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiraAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SsoTokenUso_pkey" PRIMARY KEY ("jti")
);

-- CreateTable
CREATE TABLE "ApiKeyFinanzas" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "prefijo" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "permiso" "PermisoApiKey" NOT NULL,
    "creadaPorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revocadaAt" TIMESTAMP(3),
    "revocadaPorId" TEXT,
    "ultimoUso" TIMESTAMP(3),

    CONSTRAINT "ApiKeyFinanzas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MiembroEquipo" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rol" TEXT NOT NULL,
    "bio" TEXT,
    "fotoId" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "publicado" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "MiembroEquipo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServicioWeb" (
    "id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "icono" TEXT NOT NULL DEFAULT 'code',
    "orden" INTEGER NOT NULL DEFAULT 0,
    "publicado" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ServicioWeb_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "telefono" TEXT,
    "empresa" TEXT,
    "mensaje" TEXT NOT NULL,
    "estado" "EstadoLead" NOT NULL DEFAULT 'NUEVA',
    "socioAsignadoId" TEXT,
    "clienteId" TEXT,
    "ipHash" TEXT,
    "userAgent" TEXT,
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobRun" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fin" TIMESTAMP(3),
    "ok" BOOLEAN,
    "detalle" JSONB,

    CONSTRAINT "JobRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailLog" (
    "id" TEXT NOT NULL,
    "para" TEXT NOT NULL,
    "asunto" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_clienteId_idx" ON "User"("clienteId");

-- CreateIndex
CREATE INDEX "User_rol_idx" ON "User"("rol");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiraAt_idx" ON "Session"("expiraAt");

-- CreateIndex
CREATE INDEX "LoginAttempt_email_createdAt_idx" ON "LoginAttempt"("email", "createdAt");

-- CreateIndex
CREATE INDEX "LoginAttempt_ip_createdAt_idx" ON "LoginAttempt"("ip", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OneTimeToken_tokenHash_key" ON "OneTimeToken"("tokenHash");

-- CreateIndex
CREATE INDEX "OneTimeToken_userId_idx" ON "OneTimeToken"("userId");

-- CreateIndex
CREATE INDEX "RateLimitBucket_ventanaInicio_idx" ON "RateLimitBucket"("ventanaInicio");

-- CreateIndex
CREATE INDEX "AuditLog_entidad_entidadId_idx" ON "AuditLog"("entidad", "entidadId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_idx" ON "AuditLog"("actorId");

-- CreateIndex
CREATE UNIQUE INDEX "Socio_numero_key" ON "Socio"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "Socio_userId_key" ON "Socio"("userId");

-- CreateIndex
CREATE INDEX "MovimientoSocio_periodo_idx" ON "MovimientoSocio"("periodo");

-- CreateIndex
CREATE INDEX "Cliente_estado_idx" ON "Cliente"("estado");

-- CreateIndex
CREATE INDEX "Proyecto_clienteId_idx" ON "Proyecto"("clienteId");

-- CreateIndex
CREATE INDEX "Proyecto_estado_ordenKanban_idx" ON "Proyecto"("estado", "ordenKanban");

-- CreateIndex
CREATE INDEX "BitacoraProyecto_proyectoId_createdAt_idx" ON "BitacoraProyecto"("proyectoId", "createdAt");

-- CreateIndex
CREATE INDEX "Credencial_proyectoId_idx" ON "Credencial"("proyectoId");

-- CreateIndex
CREATE INDEX "Enlace_proyectoId_idx" ON "Enlace"("proyectoId");

-- CreateIndex
CREATE INDEX "Enlace_tipo_idx" ON "Enlace"("tipo");

-- CreateIndex
CREATE UNIQUE INDEX "Cobro_claveUnica_key" ON "Cobro"("claveUnica");

-- CreateIndex
CREATE INDEX "Cobro_proyectoId_idx" ON "Cobro"("proyectoId");

-- CreateIndex
CREATE INDEX "Cobro_estado_fechaVencimiento_idx" ON "Cobro"("estado", "fechaVencimiento");

-- CreateIndex
CREATE INDEX "Pago_fecha_idx" ON "Pago"("fecha");

-- CreateIndex
CREATE INDEX "PagoItem_cobroId_idx" ON "PagoItem"("cobroId");

-- CreateIndex
CREATE INDEX "PagoItem_pagoId_idx" ON "PagoItem"("pagoId");

-- CreateIndex
CREATE UNIQUE INDEX "Documento_tipo_numero_key" ON "Documento"("tipo", "numero");

-- CreateIndex
CREATE INDEX "Suscripcion_proyectoId_idx" ON "Suscripcion"("proyectoId");

-- CreateIndex
CREATE UNIQUE INDEX "PedidoCambio_cobroId_key" ON "PedidoCambio"("cobroId");

-- CreateIndex
CREATE INDEX "PedidoCambio_proyectoId_idx" ON "PedidoCambio"("proyectoId");

-- CreateIndex
CREATE INDEX "PedidoCambio_estado_idx" ON "PedidoCambio"("estado");

-- CreateIndex
CREATE INDEX "CostoServicio_proyectoId_idx" ON "CostoServicio"("proyectoId");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumoCosto_costoId_periodo_key" ON "ConsumoCosto"("costoId", "periodo");

-- CreateIndex
CREATE INDEX "Renovacion_vencimiento_idx" ON "Renovacion"("vencimiento");

-- CreateIndex
CREATE INDEX "Monitor_pausado_proximoChequeo_idx" ON "Monitor"("pausado", "proximoChequeo");

-- CreateIndex
CREATE INDEX "ChequeoMonitor_monitorId_createdAt_idx" ON "ChequeoMonitor"("monitorId", "createdAt");

-- CreateIndex
CREATE INDEX "IncidenteMonitor_monitorId_inicio_idx" ON "IncidenteMonitor"("monitorId", "inicio");

-- CreateIndex
CREATE INDEX "Checklist_proyectoId_idx" ON "Checklist"("proyectoId");

-- CreateIndex
CREATE INDEX "Tarea_fechaDesde_fechaHasta_idx" ON "Tarea"("fechaDesde", "fechaHasta");

-- CreateIndex
CREATE INDEX "Tarea_responsableId_idx" ON "Tarea"("responsableId");

-- CreateIndex
CREATE UNIQUE INDEX "CategoriaFinanciera_clave_key" ON "CategoriaFinanciera"("clave");

-- CreateIndex
CREATE UNIQUE INDEX "MovimientoFinanciero_idExterno_key" ON "MovimientoFinanciero"("idExterno");

-- CreateIndex
CREATE INDEX "MovimientoFinanciero_fecha_idx" ON "MovimientoFinanciero"("fecha");

-- CreateIndex
CREATE INDEX "MovimientoFinanciero_tipo_estado_idx" ON "MovimientoFinanciero"("tipo", "estado");

-- CreateIndex
CREATE INDEX "SsoTokenUso_expiraAt_idx" ON "SsoTokenUso"("expiraAt");

-- CreateIndex
CREATE UNIQUE INDEX "ApiKeyFinanzas_prefijo_key" ON "ApiKeyFinanzas"("prefijo");

-- CreateIndex
CREATE UNIQUE INDEX "ApiKeyFinanzas_hash_key" ON "ApiKeyFinanzas"("hash");

-- CreateIndex
CREATE INDEX "Lead_estado_createdAt_idx" ON "Lead"("estado", "createdAt");

-- CreateIndex
CREATE INDEX "JobRun_nombre_inicio_idx" ON "JobRun"("nombre", "inicio");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OneTimeToken" ADD CONSTRAINT "OneTimeToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Socio" ADD CONSTRAINT "Socio_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cuenta" ADD CONSTRAINT "Cuenta_socioId_fkey" FOREIGN KEY ("socioId") REFERENCES "Socio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoSocio" ADD CONSTRAINT "MovimientoSocio_socioId_fkey" FOREIGN KEY ("socioId") REFERENCES "Socio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoSocio" ADD CONSTRAINT "MovimientoSocio_socioDestinoId_fkey" FOREIGN KEY ("socioDestinoId") REFERENCES "Socio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoSocio" ADD CONSTRAINT "MovimientoSocio_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "Cuenta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cliente" ADD CONSTRAINT "Cliente_logoId_fkey" FOREIGN KEY ("logoId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proyecto" ADD CONSTRAINT "Proyecto_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proyecto" ADD CONSTRAINT "Proyecto_socioReferenteId_fkey" FOREIGN KEY ("socioReferenteId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proyecto" ADD CONSTRAINT "Proyecto_logoId_fkey" FOREIGN KEY ("logoId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProyectoColaborador" ADD CONSTRAINT "ProyectoColaborador_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProyectoColaborador" ADD CONSTRAINT "ProyectoColaborador_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BitacoraProyecto" ADD CONSTRAINT "BitacoraProyecto_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Credencial" ADD CONSTRAINT "Credencial_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enlace" ADD CONSTRAINT "Enlace_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enlace" ADD CONSTRAINT "Enlace_faviconId_fkey" FOREIGN KEY ("faviconId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cobro" ADD CONSTRAINT "Cobro_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cobro" ADD CONSTRAINT "Cobro_suscripcionId_fkey" FOREIGN KEY ("suscripcionId") REFERENCES "Suscripcion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cobro" ADD CONSTRAINT "Cobro_renovacionId_fkey" FOREIGN KEY ("renovacionId") REFERENCES "Renovacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pago" ADD CONSTRAINT "Pago_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "Cuenta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PagoItem" ADD CONSTRAINT "PagoItem_pagoId_fkey" FOREIGN KEY ("pagoId") REFERENCES "Pago"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PagoItem" ADD CONSTRAINT "PagoItem_cobroId_fkey" FOREIGN KEY ("cobroId") REFERENCES "Cobro"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Documento" ADD CONSTRAINT "Documento_pagoId_fkey" FOREIGN KEY ("pagoId") REFERENCES "Pago"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoCobro" ADD CONSTRAINT "DocumentoCobro_documentoId_fkey" FOREIGN KEY ("documentoId") REFERENCES "Documento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoCobro" ADD CONSTRAINT "DocumentoCobro_cobroId_fkey" FOREIGN KEY ("cobroId") REFERENCES "Cobro"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Suscripcion" ADD CONSTRAINT "Suscripcion_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Suscripcion" ADD CONSTRAINT "Suscripcion_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistorialTarifa" ADD CONSTRAINT "HistorialTarifa_suscripcionId_fkey" FOREIGN KEY ("suscripcionId") REFERENCES "Suscripcion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PedidoCambio" ADD CONSTRAINT "PedidoCambio_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PedidoCambio" ADD CONSTRAINT "PedidoCambio_cobroId_fkey" FOREIGN KEY ("cobroId") REFERENCES "Cobro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostoServicio" ADD CONSTRAINT "CostoServicio_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumoCosto" ADD CONSTRAINT "ConsumoCosto_costoId_fkey" FOREIGN KEY ("costoId") REFERENCES "CostoServicio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumoCosto" ADD CONSTRAINT "ConsumoCosto_cobroId_fkey" FOREIGN KEY ("cobroId") REFERENCES "Cobro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Renovacion" ADD CONSTRAINT "Renovacion_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenovacionHistorial" ADD CONSTRAINT "RenovacionHistorial_renovacionId_fkey" FOREIGN KEY ("renovacionId") REFERENCES "Renovacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Monitor" ADD CONSTRAINT "Monitor_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChequeoMonitor" ADD CONSTRAINT "ChequeoMonitor_monitorId_fkey" FOREIGN KEY ("monitorId") REFERENCES "Monitor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncidenteMonitor" ADD CONSTRAINT "IncidenteMonitor_monitorId_fkey" FOREIGN KEY ("monitorId") REFERENCES "Monitor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlantillaChecklistItem" ADD CONSTRAINT "PlantillaChecklistItem_plantillaId_fkey" FOREIGN KEY ("plantillaId") REFERENCES "PlantillaChecklist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Checklist" ADD CONSTRAINT "Checklist_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Checklist" ADD CONSTRAINT "Checklist_plantillaId_fkey" FOREIGN KEY ("plantillaId") REFERENCES "PlantillaChecklist"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistItem" ADD CONSTRAINT "ChecklistItem_checklistId_fkey" FOREIGN KEY ("checklistId") REFERENCES "Checklist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tarea" ADD CONSTRAINT "Tarea_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tarea" ADD CONSTRAINT "Tarea_responsableId_fkey" FOREIGN KEY ("responsableId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoFinanciero" ADD CONSTRAINT "MovimientoFinanciero_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "CategoriaFinanciera"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoFinanciero" ADD CONSTRAINT "MovimientoFinanciero_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoFinanciero" ADD CONSTRAINT "MovimientoFinanciero_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "Cuenta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoFinanciero" ADD CONSTRAINT "MovimientoFinanciero_recurrenciaId_fkey" FOREIGN KEY ("recurrenciaId") REFERENCES "RecurrenciaGasto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurrenciaGasto" ADD CONSTRAINT "RecurrenciaGasto_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "CategoriaFinanciera"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SsoTokenUso" ADD CONSTRAINT "SsoTokenUso_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MiembroEquipo" ADD CONSTRAINT "MiembroEquipo_fotoId_fkey" FOREIGN KEY ("fotoId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_socioAsignadoId_fkey" FOREIGN KEY ("socioAsignadoId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;
