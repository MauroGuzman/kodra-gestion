# Guía de uso

Todos los montos se muestran con formato argentino y todas las fechas en hora de Tucumán. Los filtros por mes toman el **mes calendario completo** (del día 1 al último día) y lo aclaran en pantalla.

## Panel interno

| Sección | Para qué sirve |
|---|---|
| **Inicio** | Panel del día: cobrado del mes, pendientes, vencidos, próximos vencimientos, renovaciones, monitores caídos, tareas de hoy y saldo de cada socio. |
| **Proyectos** | Kanban por estado: propuesta, en desarrollo, entregado, en mantenimiento y cerrado. Se arrastra con mouse, con el dedo o con el teclado. Cada tarjeta muestra la *salud*: rojo si hay cobros vencidos, el sitio está caído o hay una renovación o SSL vencidos; amarillo si algo está por vencer. Desde la tarjeta se entra a la ficha del proyecto. |
| **Ficha del proyecto** | Datos, colaboradores, bitácora, credenciales (sólo referencias a la bóveda), cobros y pagos, plan, cambios, costos, renovaciones, enlaces, monitoreo, checklists y *Acceso* (SSO y API del cliente). |
| **Clientes** | Alta y edición de empresas y contactos, accesos al portal y el estado de cuenta de cada cliente. Un cliente con datos asociados no se puede borrar. |
| **Cobros** | Cobros únicos, mensualidades y presupuestos aprobados. Permite registrar un pago simple o uno que cubre varios cobros, en ARS o USD con la cotización del día. También genera recibos PDF correlativos y avisos por WhatsApp. |
| **Planes** | Planes de mantenimiento y suscripciones con tarifa propia y día de cobro. Las mensualidades se generan solas y avisan cuando toca revisar la tarifa. |
| **Cambios** | Pedidos de cambio de los clientes, con este flujo: pedido → presupuesto → aprobado o rechazado → entregado. Al aprobarse se crea el cobro. |
| **Servicios** | Costos de terceros (hosting, dominios, licencias) y renovaciones con alerta previa. Los consumos del mes se pueden consolidar en un cobro. |
| **Enlaces** | Todos los enlaces de los proyectos (producción, staging, repositorio, diseño, documentación), con buscador. |
| **Monitoreo** | Chequeo HTTP y SSL de cada sitio cada minuto, con disponibilidad de las últimas 24 h, latencia, días que le quedan al certificado e historial de incidentes. Cuando un sitio se cae o se restablece, avisa por correo. |
| **Tareas** | Agenda semanal por persona, en dos vistas: por proyecto y calendario. Marca en rojo los días con más de 8 h cargadas. Las tareas se pueden duplicar a la semana siguiente. |
| **Finanzas** | Entradas y salidas del mes (realizadas y futuras), por categoría, cuenta y proyecto, más gastos recurrentes. Los pagos de clientes se leen en vivo y no se cargan dos veces. |
| **Socios** | Liquidación mensual: participación de cada socio, reintegros, dinero ya en su poder, retiros y transferencias para quedar a mano. Permite cerrar el mes. |
| **Reportes** | Evolución de ingresos y gastos, ingresos por tipo, facturación por cliente, márgenes por proyecto e historial de saldos de los socios. Se exporta a CSV para Excel. |
| **Web** | Contenido del sitio público: textos, equipo, servicios y qué proyectos y clientes se publican, con vista previa en computadora y celular. Incluye la **bandeja de leads**, donde cada lead se asigna, se le cambia el estado y se convierte en cliente. |
| **Configuración** | Usuarios y roles, parámetros (seguridad, cotización, alertas), sociedad (porcentajes), plantillas de checklist, API keys, automatización (ejecuciones y correos enviados) y auditoría. |
| **Buscador** (Ctrl+K) | Proyectos, clientes, enlaces, cobros y gastos, respetando los permisos de cada usuario. |

### Roles

- **Socio administrador** (los 3 socios): acceso total.
- **Colaborador**: sólo ve los proyectos donde está asignado, con sus enlaces, checklists, monitoreo y tareas. No ve montos, finanzas, sociedad ni configuración. Puede cargarse tareas a sí mismo.
- **Cliente**: sólo usa el portal.

## Portal de clientes (`/portal`)

El cliente entra con el acceso que le crea Kodra: recibe un enlace de activación por correo, elige su contraseña y puede activar 2FA. También puede entrar por SSO desde su propio sistema.

En el portal ve:
- Sus proyectos y su estado.
- Los cobros pendientes y vencidos, y sus pagos.
- Su plan vigente.
- Los presupuestos de cambios: el administrador del cliente los aprueba o rechaza desde ahí.
- Un formulario para pedir nuevas funcionalidades.

Nunca ve datos de otra empresa.

## Sitio público

El sitio vive en su propio dominio, con estas páginas: inicio, quiénes somos, servicios, portfolio, clientes y contacto. Sólo muestra lo publicado desde *Web*. Los mensajes del formulario llegan a la bandeja de leads y avisan por correo a los socios.

## Instalar como aplicación

Desde el navegador del celular o de la computadora se puede usar "Instalar aplicación" o "Agregar a pantalla de inicio". En celular, la navegación pasa a una barra inferior.
