/** Set mínimo de íconos lineales (trazo 1.6) para no depender de librerías externas. */
const P: Record<string, string> = {
  inicio: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  proyectos: "M4 4h6v16H4zM14 4h6v9h-6z",
  clientes: "M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3 3 0 0 1 0 5.7",
  cobros: "M3 6h18v12H3zM3 10h18M7 15h3",
  finanzas: "M4 19V9M10 19V5M16 19v-7M22 19H2",
  socios: "M12 3v18M5 8l7-5 7 5M5 8v4a7 7 0 0 0 14 0V8",
  tareas: "M8 3v3M16 3v3M3 8h18M4 5h16v16H4zM8 13l2.5 2.5L16 11",
  monitoreo: "M3 12h4l3-8 4 16 3-8h4",
  enlaces: "M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1",
  cambios: "M4 7h11l-3-3M20 17H9l3 3",
  renovaciones: "M20 11a8 8 0 1 0-2.34 5.66M20 4v7h-7",
  reportes: "M4 4v16h16M8 14l3-3 3 3 5-5",
  web: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
  config: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6 1.7 1.7 0 0 0 10 3.05V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.14.34.37.62.66.82.3.2.64.31 1 .31H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51.87",
  buscar: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16M21 21l-4.35-4.35",
  mas: "M12 5v14M5 12h14",
  menu: "M4 6h16M4 12h16M4 18h16",
  salir: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  izq: "M15 18l-6-6 6-6",
  der: "M9 18l6-6-6-6",
  check: "M5 12l5 5L20 7",
  alerta: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0",
  dolar: "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  pdf: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 15h6M9 18h4",
  whatsapp: "M3 21l1.65-4.95A8.5 8.5 0 1 1 8 19.5zM9 9.5c0 3 2.5 5.5 5.5 5.5l1.5-1.5-2-1-1 .9c-1-.4-2-1.4-2.4-2.4l.9-1-1-2z",
  usuario: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
  candado: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
  llave: "M15 7a4 4 0 1 1-3.87 5H3v4h3v-2h2v2h3.13A4 4 0 0 1 15 7",
  bandeja: "M22 12h-6l-2 3h-4l-2-3H2M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11",
  copiar: "M9 9h11v11H9zM5 15H4V4h11v1",
  ojo: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  basura: "M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14",
  editar: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  reloj: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2",
  rayo: "M13 2 3 14h9l-1 8 10-12h-9z",
};

export function Icono({ nombre, className = "h-4 w-4" }: { nombre: keyof typeof P | string; className?: string }) {
  const d = P[nombre] ?? P.mas;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={d} />
    </svg>
  );
}
