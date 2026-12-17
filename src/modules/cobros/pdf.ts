/**
 * Recibos de cobro y comprobantes de pago en PDF (RF-COB-07), con numeración
 * correlativa e identidad visual de Kodra. Se generan a demanda desde la base,
 * así el PDF siempre refleja el documento emitido.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { prisma } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { formatFecha, formatFechaHora } from "@/lib/fechas";
import { D, dec, formatMonto, formatNumero, type MonedaT } from "@/lib/dinero";
import { MEDIO_PAGO, TIPO_COBRO } from "@/lib/etiquetas";

const NEGRO = rgb(0.031, 0.035, 0.039);
const MENTA = rgb(0.11, 0.878, 0.604);
const VERDE = rgb(0.063, 0.725, 0.506);
const GRIS = rgb(0.39, 0.45, 0.55);
const TEXTO = rgb(0.1, 0.12, 0.15);
const LINEA = rgb(0.86, 0.88, 0.9);

/** pdf-lib con fuentes estándar usa WinAnsi: normalizamos caracteres fuera de rango. */
function t(s: string): string {
  return s
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");
}

export function numeroDocumento(numero: number) {
  return `0001-${String(numero).padStart(8, "0")}`;
}

function wrap(text: string, font: PDFFont, size: number, max: number): string[] {
  const words = t(text).split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

function isotipo(page: PDFPage, x: number, y: number, s: number) {
  // (x, y) = esquina inferior izquierda; el glifo se dibuja con paths SVG (eje Y hacia abajo)
  page.drawCircle({ x: x + s / 2, y: y + s / 2, size: s / 2, color: rgb(0.043, 0.051, 0.055) });
  page.drawCircle({ x: x + s / 2, y: y + s / 2, size: s * 0.33, borderColor: VERDE, borderWidth: 0.4, borderOpacity: 0.4 });
  const k = (s * 0.64) / 100;
  const ox = x + s * 0.18;
  const top = y + s - s * 0.18;
  const blanco = rgb(0.973, 0.98, 0.988);
  page.drawSvgPath("M30 20 L41 20 L41 80 L30 80 Z", { x: ox, y: top, scale: k, color: blanco });
  page.drawSvgPath("M41 53 L60 40 L70.5 40 L50 58 L62.6 80 L54.5 80 L41 64 Z", { x: ox, y: top, scale: k, color: blanco });
  page.drawSvgPath("M63.5 70.2 L78.3 70.2 L78.3 80 L63.5 80 Z", { x: ox, y: top, scale: k, color: MENTA });
}

export async function generarPdfDocumento(documentoId: string): Promise<{ bytes: Uint8Array; nombre: string } | null> {
  const doc = await prisma.documento.findUnique({
    where: { id: documentoId },
    include: {
      cobros: { include: { cobro: { include: { proyecto: { include: { cliente: true } } } } } },
      pago: { include: { cuenta: true, items: { include: { cobro: { include: { proyecto: true } } } } } },
    },
  });
  if (!doc) return null;
  const soc = await getConfig("sociedad");
  const emisor = doc.emitidoPorId ? await prisma.user.findUnique({ where: { id: doc.emitidoPorId }, select: { nombre: true } }) : null;
  const cliente = doc.cobros[0]?.cobro.proyecto.cliente ?? doc.pago?.items[0]?.cobro.proyecto.clienteId;

  const pdf = await PDFDocument.create();
  pdf.setTitle(`${doc.tipo === "RECIBO_COBRO" ? "Recibo de cobro" : "Comprobante de pago"} ${numeroDocumento(doc.numero)} - Kodra`);
  pdf.setAuthor("Kodra");
  pdf.setCreator("Kodra · Sistema de gestión");
  const page = pdf.addPage([595.28, 841.89]); // A4
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = page.getWidth();
  const M = 42;

  // Encabezado
  page.drawRectangle({ x: 0, y: 841.89 - 110, width: W, height: 110, color: NEGRO });
  isotipo(page, M, 841.89 - 92, 70);
  page.drawText("kodra", { x: M + 82, y: 841.89 - 55, size: 22, font: bold, color: rgb(0.973, 0.98, 0.988) });
  page.drawRectangle({ x: M + 82 + bold.widthOfTextAtSize("kodra", 22) + 1, y: 841.89 - 55, width: 4, height: 4, color: MENTA });
  page.drawText(t(soc.razonSocial || soc.nombre), { x: M + 82, y: 841.89 - 72, size: 8.5, font, color: rgb(0.58, 0.64, 0.72) });
  const datosSoc = [soc.cuit ? `CUIT ${soc.cuit}` : "", soc.domicilio].filter(Boolean).join(" · ");
  if (datosSoc) page.drawText(t(datosSoc), { x: M + 82, y: 841.89 - 84, size: 8.5, font, color: rgb(0.58, 0.64, 0.72) });

  const titulo = doc.tipo === "RECIBO_COBRO" ? "RECIBO DE COBRO" : "COMPROBANTE DE PAGO";
  page.drawText(titulo, { x: W - M - bold.widthOfTextAtSize(titulo, 13), y: 841.89 - 50, size: 13, font: bold, color: MENTA });
  const nro = `N° ${numeroDocumento(doc.numero)}`;
  page.drawText(t(nro), { x: W - M - bold.widthOfTextAtSize(t(nro), 11), y: 841.89 - 68, size: 11, font: bold, color: rgb(0.973, 0.98, 0.988) });
  const fecha = `Emitido: ${formatFechaHora(doc.emitidoAt)}`;
  page.drawText(fecha, { x: W - M - font.widthOfTextAtSize(fecha, 8.5), y: 841.89 - 84, size: 8.5, font, color: rgb(0.58, 0.64, 0.72) });
  page.drawText("Documento no válido como factura", { x: W - M - font.widthOfTextAtSize("Documento no válido como factura", 7.5), y: 841.89 - 97, size: 7.5, font, color: rgb(0.45, 0.5, 0.58) });

  let y = 841.89 - 140;
  // Cliente
  const cli = typeof cliente === "object" && cliente ? cliente : doc.pago ? await prisma.cliente.findFirst({ where: { proyectos: { some: { id: doc.pago.items[0]?.cobro.proyectoId } } } }) : null;
  page.drawText("CLIENTE", { x: M, y, size: 8, font: bold, color: GRIS });
  y -= 15;
  page.drawText(t(cli?.razonSocial || cli?.nombre || "-"), { x: M, y, size: 12, font: bold, color: TEXTO });
  y -= 14;
  const datosCli = [cli?.cuit ? `CUIT ${cli.cuit}` : "", cli?.condicionIva ?? "", cli?.domicilioFiscal ?? "", cli?.email ?? ""].filter(Boolean).join(" · ");
  if (datosCli) {
    page.drawText(t(datosCli), { x: M, y, size: 9, font, color: GRIS });
    y -= 14;
  }

  if (doc.pago) {
    const det = `Fecha de acreditación: ${formatFecha(doc.pago.fecha)} · Medio: ${MEDIO_PAGO[doc.pago.medio]} · Recibido en: ${doc.pago.cuenta.nombre}${doc.pago.anulado ? " · ANULADO" : ""}`;
    for (const l of wrap(det, font, 9, W - 2 * M)) {
      page.drawText(l, { x: M, y, size: 9, font, color: doc.pago.anulado ? rgb(0.8, 0.2, 0.2) : TEXTO });
      y -= 13;
    }
  }
  y -= 10;

  // Tabla
  const cols = doc.tipo === "RECIBO_COBRO" ? [M, M + 230, M + 330, W - M] : [M, M + 230, M + 330, W - M];
  page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 22, color: rgb(0.95, 0.97, 0.96) });
  const heads = doc.tipo === "RECIBO_COBRO" ? ["Concepto", "Proyecto", "Vencimiento", "Saldo a abonar"] : ["Concepto", "Proyecto", "Cotización", "Importe abonado"];
  heads.forEach((h, i) => {
    const x = i === 3 ? cols[3] - bold.widthOfTextAtSize(h, 8.5) : cols[i] + 6;
    page.drawText(h, { x, y: y + 2, size: 8.5, font: bold, color: GRIS });
  });
  y -= 24;

  const totales: Record<MonedaT, InstanceType<typeof D>> = { ARS: new D(0), USD: new D(0) };
  let totalLocal = new D(0);
  const filas =
    doc.tipo === "RECIBO_COBRO"
      ? doc.cobros.map(({ cobro: c }) => {
          const saldo = dec(c.monto).sub(dec(c.montoPagado));
          totales[c.moneda] = totales[c.moneda].add(saldo);
          return { concepto: `${TIPO_COBRO[c.tipo]}: ${c.descripcion}`, proyecto: c.proyecto.nombre, col3: formatFecha(c.fechaVencimiento), importe: formatMonto(saldo, c.moneda), sub: dec(c.montoPagado).gt(0) ? `Total ${formatMonto(c.monto, c.moneda)} · pagado ${formatMonto(c.montoPagado, c.moneda)}` : "" };
        })
      : (doc.pago?.items ?? []).map((it) => {
          totales[it.moneda] = totales[it.moneda].add(it.monto);
          totalLocal = totalLocal.add(it.montoLocal);
          return {
            concepto: `${TIPO_COBRO[it.cobro.tipo]}: ${it.cobro.descripcion}`,
            proyecto: it.cobro.proyecto.nombre,
            col3: it.cotizacion ? `$ ${formatNumero(it.cotizacion)}` : "-",
            importe: formatMonto(it.monto, it.moneda),
            sub: it.moneda === "USD" ? `Equivalente: ${formatMonto(it.montoLocal, "ARS")}` : "",
          };
        });

  for (const f of filas) {
    const lc = wrap(f.concepto, font, 9, 215);
    const lp = wrap(f.proyecto, font, 9, 95);
    const h = Math.max(lc.length, lp.length) * 12 + (f.sub ? 11 : 0) + 8;
    lc.forEach((l, i) => page.drawText(l, { x: cols[0] + 6, y: y - i * 12, size: 9, font, color: TEXTO }));
    lp.forEach((l, i) => page.drawText(l, { x: cols[1] + 6, y: y - i * 12, size: 9, font, color: TEXTO }));
    page.drawText(t(f.col3), { x: cols[2] + 6, y, size: 9, font, color: TEXTO });
    page.drawText(t(f.importe), { x: cols[3] - bold.widthOfTextAtSize(t(f.importe), 9.5), y, size: 9.5, font: bold, color: TEXTO });
    if (f.sub) page.drawText(t(f.sub), { x: cols[0] + 6, y: y - Math.max(lc.length, lp.length) * 12, size: 7.5, font, color: GRIS });
    y -= h;
    page.drawLine({ start: { x: M, y: y + 6 }, end: { x: W - M, y: y + 6 }, thickness: 0.5, color: LINEA });
    if (y < 140) break;
  }

  y -= 10;
  const lineasTotal: string[] = [];
  if (!totales.ARS.isZero()) lineasTotal.push(`Total ARS: ${formatMonto(totales.ARS, "ARS")}`);
  if (!totales.USD.isZero()) lineasTotal.push(`Total USD: ${formatMonto(totales.USD, "USD")}`);
  if (doc.tipo === "COMPROBANTE_PAGO" && !totales.USD.isZero()) lineasTotal.push(`Total en moneda local: ${formatMonto(totalLocal, "ARS")}`);
  for (const l of lineasTotal) {
    const s = t(l);
    page.drawText(s, { x: W - M - bold.widthOfTextAtSize(s, 11), y, size: 11, font: bold, color: TEXTO });
    y -= 16;
  }

  if (doc.pago?.notas) {
    y -= 8;
    page.drawText("Notas", { x: M, y, size: 8, font: bold, color: GRIS });
    y -= 12;
    for (const l of wrap(doc.pago.notas, font, 9, W - 2 * M).slice(0, 6)) {
      page.drawText(l, { x: M, y, size: 9, font, color: TEXTO });
      y -= 12;
    }
  }

  // Pie
  page.drawLine({ start: { x: M, y: 70 }, end: { x: W - M, y: 70 }, thickness: 0.5, color: LINEA });
  page.drawText(t(`Emitido por ${emisor?.nombre ?? "Kodra"} · Kodra · Estudio de desarrollo de software`), { x: M, y: 55, size: 8, font, color: GRIS });
  page.drawRectangle({ x: W - M - 18, y: 52, width: 18, height: 4, color: MENTA });

  const bytes = await pdf.save();
  const pref = doc.tipo === "RECIBO_COBRO" ? "recibo" : "comprobante";
  return { bytes, nombre: `kodra-${pref}-${numeroDocumento(doc.numero)}.pdf` };
}
