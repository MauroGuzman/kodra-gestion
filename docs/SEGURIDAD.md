# Seguridad

| Tema | Cómo está resuelto |
|---|---|
| Contraseñas | bcrypt (12 rondas). Contraseña temporal obligatoria de cambiar al primer ingreso. |
| Login | Bloqueo de la cuenta tras N intentos fallidos durante M minutos (configurable en *Configuración › Parámetros*), más límite por IP. Todo intento queda registrado. |
| 2FA | TOTP (RFC 6238) opcional para panel y portal. La semilla se guarda cifrada y el alta muestra un QR. |
| Sesiones | Token opaco en cookie `HttpOnly` + `SameSite=Lax` (`Secure` con `COOKIE_SECURE=true`). En la base sólo se guarda su hash. Las cookies del panel y del portal son distintas. |
| Roles (RBAC) | **Socio**: todo. **Colaborador**: sólo los proyectos asignados, sin finanzas ni sociedad. **Cliente**: sólo el portal de su empresa. Se valida en el servidor en cada página, acción y API; el menú sólo oculta lo que el servidor igual bloquea. |
| Aislamiento del portal | Cada consulta filtra por el `clienteId` de la sesión; nunca se usa un ID enviado por el navegador. |
| Credenciales de terceros | **Nunca** se guardan en texto plano. Sólo se guarda una *referencia* a la bóveda o al gestor (nombre del ítem, URL, usuario), nunca la contraseña. |
| Secretos de proyecto y 2FA | AES-256-GCM con `APP_ENCRYPTION_KEY`. Revelar o rotar una clave queda auditado. |
| API keys | Sólo se guarda su hash SHA-256 y se muestran una vez. Permisos de lectura o de lectura/escritura. Se pueden revocar. |
| Tokens | El SSO y la API usan audiencias distintas y vida máxima de 120 s y 600 s. El `jti` del SSO es de un solo uso. Sólo se aceptan roles de administrador. |
| Auditoría | Las acciones críticas (finanzas, cobros, usuarios, permisos, claves, SSO, API) registran quién las hizo, cuándo, desde qué IP y qué cambió. Se consultan en *Configuración › Auditoría*. |
| Sitio público | Muestra sólo lo marcado como publicable. Nunca expone montos, credenciales, notas internas ni propuestas en curso. Los logos e imágenes se sirven sólo si están publicados. |
| Formulario de contacto | Campo trampa (honeypot), sello de tiempo firmado (HMAC), límite por IP (5 por hora y 15 por día; la IP se guarda como hash) y un máximo de enlaces por mensaje. |
| Dominios | El panel envía `noindex` y su `robots.txt` bloquea todo. En el dominio público no existen las rutas del panel ni de las APIs. Headers `X-Frame-Options`, `nosniff` y `Referrer-Policy`. |
| Monitoreo | Las URLs se validan para no apuntar a redes privadas (anti-SSRF). |
| Respaldos | `pg_dump` diario, que incluye logos e imágenes porque viven en la base. |
