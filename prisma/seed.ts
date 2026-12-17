/**
 * Seed idempotente: se ejecuta en cada arranque del contenedor (después de las
 * migraciones). Sólo crea lo que falta; nunca pisa datos editados por los socios.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const CATEGORIAS = [
  { clave: "SERVIDORES", nombre: "Servidores / Infraestructura", color: "#38BDF8" },
  { clave: "IA", nombre: "Suscripciones IA / Claude", color: "#A78BFA" },
  { clave: "DOMINIOS", nombre: "Dominios / Herramientas", color: "#F472B6" },
  { clave: "IMPUESTOS", nombre: "Impuestos", color: "#F59E0B" },
  { clave: "HONORARIOS", nombre: "Honorarios", color: "#10B981" },
  { clave: "OTROS", nombre: "Otros", color: "#94A3B8" },
];

const COLORES_SOCIOS = ["#10B981", "#38BDF8", "#F59E0B"];

const PLANTILLAS = [
  {
    nombre: "Inicio de proyecto (estándar)",
    fase: "INICIO" as const,
    items: [
      "Reunión de relevamiento con el cliente",
      "Propuesta y presupuesto aprobados",
      "Cobro del anticipo registrado",
      "Repositorio Git creado y compartido",
      "Entorno de staging configurado",
      "Credenciales cargadas en la bóveda del equipo",
      "Diseño / prototipo aprobado",
    ],
  },
  {
    nombre: "Entrega de proyecto (estándar)",
    fase: "ENTREGA" as const,
    items: [
      "Dominio y DNS apuntando a producción",
      "Certificado SSL activo",
      "Monitor de disponibilidad creado",
      "Analítica instalada",
      "Copias de seguridad configuradas",
      "Capacitación al cliente realizada",
      "Accesos al portal entregados",
      "Plan de mantenimiento ofrecido",
      "Cobro final registrado",
    ],
  },
];

const SERVICIOS = [
  { titulo: "Sitios web", descripcion: "Sitios institucionales rápidos, accesibles y fáciles de administrar.", icono: "globe" },
  { titulo: "Tiendas online", descripcion: "E-commerce con pagos, envíos e integración con tus sistemas.", icono: "cart" },
  { titulo: "Apps móviles", descripcion: "Aplicaciones para iOS y Android pensadas para tus usuarios.", icono: "phone" },
  { titulo: "Sistemas a medida", descripcion: "Software de gestión que se adapta a cómo trabaja tu empresa.", icono: "code" },
  { titulo: "Integraciones e IA", descripcion: "Conectamos APIs y sumamos inteligencia artificial a tus procesos.", icono: "spark" },
  { titulo: "Mantenimiento", descripcion: "Monitoreo, actualizaciones y soporte para que todo siga funcionando.", icono: "shield" },
];

async function main() {
  // --- Socios, usuarios y cuentas -------------------------------------------
  const passInicial = process.env.SEED_PASSWORD_INICIAL || "Kodra-Cambiar-2026!";
  for (let n = 1; n <= 3; n++) {
    const email = (process.env[`SOCIO${n}_EMAIL`] || `socio${n}@kodra.com`).toLowerCase();
    const nombre = process.env[`SOCIO${n}_NOMBRE`] || `Socio ${n}`;
    let socio = await prisma.socio.findUnique({ where: { numero: n } });
    if (!socio) {
      let user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        user = await prisma.user.create({
          data: {
            email,
            nombre,
            rol: "SOCIO",
            passwordHash: await bcrypt.hash(passInicial, 12),
            color: COLORES_SOCIOS[n - 1],
          },
        });
        console.log(`[seed] Usuario socio creado: ${email}`);
      }
      socio = await prisma.socio.create({
        data: { numero: n, nombre, userId: user.id, porcentaje: n === 1 ? "33.3334" : "33.3333", color: COLORES_SOCIOS[n - 1] },
      });
    }
    const cuenta = await prisma.cuenta.findFirst({ where: { tipo: "SOCIO", socioId: socio.id } });
    if (!cuenta) await prisma.cuenta.create({ data: { nombre: `Bolsillo · ${socio.nombre}`, tipo: "SOCIO", socioId: socio.id } });
  }
  if (!(await prisma.cuenta.findFirst({ where: { tipo: "CAJA_COMUN" } }))) {
    await prisma.cuenta.create({ data: { nombre: "Caja Común Kodra", tipo: "CAJA_COMUN" } });
  }

  // --- Categorías financieras ----------------------------------------------
  for (const c of CATEGORIAS) {
    await prisma.categoriaFinanciera.upsert({
      where: { clave: c.clave },
      create: { ...c, sistema: true },
      update: {},
    });
  }

  // --- Secuencias de documentos ---------------------------------------------
  for (const nombre of ["RECIBO_COBRO", "COMPROBANTE_PAGO"]) {
    await prisma.secuencia.upsert({ where: { nombre }, create: { nombre, ultimo: 0 }, update: {} });
  }

  // --- Plantillas de checklist por defecto -----------------------------------
  if ((await prisma.plantillaChecklist.count()) === 0) {
    for (const p of PLANTILLAS) {
      await prisma.plantillaChecklist.create({
        data: {
          nombre: p.nombre,
          fase: p.fase,
          porDefecto: true,
          items: { create: p.items.map((texto, i) => ({ texto, orden: i })) },
        },
      });
    }
  }

  // --- Servicios del sitio público ------------------------------------------
  if ((await prisma.servicioWeb.count()) === 0) {
    await prisma.servicioWeb.createMany({ data: SERVICIOS.map((s, i) => ({ ...s, orden: i })) });
  }

  console.log("[seed] OK");
}

main()
  .catch((e) => {
    console.error("[seed] Error", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
