# Roles

Ronda 2 · 2026-12-21. El panel usa Cognito para entrar y la base guarda el rol de cada persona (`dueno`, `admin`,
`personal`, `guia`) y si está activa (D-16). **Cambio en la ronda 2:** la agencia aceptó por defecto los permisos
propuestos (D-63): **acceso completo solo para los dueños**; quien atiende reservas ve y gestiona reservas y salidas y
registra pagos, pero no descarga la lista de clientes ni ve las ventas totales. Falta la lista de personas (A-9 f):
si hay empleados que no son dueños, los permisos por rol entran en la Fase 1.

## Lista de roles
| Rol | Existe hoy | Descripción | Fase |
|---|---|---|---|
| **Visitante / turista** | Sí `[ACTUAL]` | Cualquiera sin cuenta. Ve tours, promociones vigentes y fechas con cupo; crea reservas de hasta 4 personas o el máximo del tour (D-69); para grupos más grandes, WhatsApp. No ve datos de nadie. | 1 |
| **Turista con reserva** (sin cuenta) | No · mecanismo `[DECIDIDO]` (D-35) | Recibe el comprobante y la confirmación por correo. En Fase 2, con un enlace de un solo uso (vence en 24 h) ve su reserva, pide cambio o cancelación hasta 48 h antes (D-54) y se da de baja. Si la agencia contrata el pago con tarjeta (requerimiento aparte, D-73), paga el anticipo con tarjeta desde un enlace. | 1 (correos) · 2 (enlace) |
| **Cliente registrado** | No `[PROPUESTA]` | Turista con cuenta, separado del panel (D-37). Ve el historial de sus reservas, incluidas las hechas sin cuenta con el mismo correo. | 3 |
| **Dueño** | Rol `dueno` en la base · permisos `[DECIDIDO por defecto]` (D-63) | Acceso completo: dashboard con ventas, reservas, tours y precios, promociones, cortesías, clientes y exportación, reembolsos. En Fase 2 además administra usuarios del panel y valores del negocio. | 1 |
| **Administrador** | Sí `[ACTUAL]` · rol `admin` en la base | "Administra todo" según el cuestionario: mismos permisos que el dueño salvo administrar usuarios y valores del negocio. Si la agencia no tiene a nadie así (A-9 f), el rol no se usa al lanzar. | 1 |
| **Personal de reservas** | Rol `personal` en la base · permisos `[DECIDIDO por defecto]` (D-63) | Atiende WhatsApp: ve y gestiona reservas (crear, confirmar, cambiar fecha, cancelar con motivo) y salidas (abrir, cerrar, cupo), registra pagos. **No** ve ventas totales, **no** exporta clientes, no edita precios, no registra reembolsos ni da cortesías (P-31). | 1 si hay empleados (A-9 f) · si no, 2 |
| **Guía / operador** | Rol `guia` en la base · pantallas `[PROPUESTA]` | Ve solo la lista de viajeros de sus salidas y marca asistencia. La agencia lo dejó para más adelante (D-63). | 3 |
| **Sistema** | Parcial | Procesos automáticos de la API: liberar pendientes a las 3 h de horario de atención (D-68) (el cupo se libera al instante; el estado `vencida` se marca cada pocos minutos), enviar avisos y comprobantes por correo con reintentos, recordatorios (F2), registrar pagos con tarjeta (F2). | 1 |

Nadie puede registrarse en el panel por su cuenta (D-37). En Fase 1 el alta la hace una persona del equipo técnico
(en Cognito y en la base); en Fase 2, el dueño desde el panel (H-CTA-6).

## Permisos por módulo
Leyenda: **V** ver · **C** crear · **E** editar · **B** borrar/cancelar · **—** sin acceso · *(prop.)* = propuesta.

| Módulo | Visitante | Turista con reserva | Cliente registrado *(prop.)* | Personal | Guía *(prop.)* | Administrador | Dueño |
|---|---|---|---|---|---|---|---|
| Catálogo de tours y salidas | V (activos) | V | V | V, E salidas (abrir/cerrar, cupo) | V sus salidas | V C E B | V C E B |
| Reservas | C (hasta 4 personas o el máximo del tour) | V la suya, pedir cambio/cancelación hasta 48 h antes *(F2)* | V las suyas, C | V C E B (con motivo) | V sus salidas (lista) | V C E B | V C E B |
| Pagos y anticipos | — | V lo pagado; pagar anticipo con tarjeta *(F2, si se contrata, D-73)* | V | V C (registrar pago) | — | V C E (reembolsos) | V C E (reembolsos) |
| Cortesías (100 %) | — | — | — | — *(P-31)* | — | C *(P-31)* | C |
| Notificaciones | recibe | recibe | recibe | recibe avisos de reservas | recibe lista del día | configura | configura |
| Cuentas e inicio de sesión | registrarse *(F3)* | pedir enlace al correo *(F2)* | E sus datos, borrar cuenta | entrar al panel (2.º factor) | entrar al panel (2.º factor) | entrar (2.º factor) | E usuarios del panel *(F2)* |
| Panel de operación | — | — | — | V E | V (vista guía) | V E | V E |
| Dashboard | — | — | — | V solo ocupación | — | V | V |
| Promociones (códigos hasta 50 %) | V vigentes, usar código | — | V vigentes y privadas propias *(F3)* | V | — | V C E B | V C E B |
| Clientes y marketing | darse de baja | darse de baja | E preferencias | V (sin exportar) | — | V, exportar, escribir | V, exportar, anonimizar |
| Contenido y políticas | V | V | V | V | V | E | E |
| Bitácora / historial | — | — | — | V de sus reservas | — | V | V |
| Valores del negocio | — | — | — | — | — | V | V E *(F2)* |

## Reglas de acceso
`[ACTUAL]` en el sitio actual:
- El público solo lee tours activos, promociones vigentes y salidas futuras con cupo; crea reservas solo por la función del servidor que valida cupo y precio.
- Nadie sin rol de administrador puede leer reservaciones ni la base de clientes.

`[DECIDIDO]` para la plataforma nueva (D-13, D-16, D-37, D-63):
- Solo la API habla con la base; el navegador nunca. La API niega todo por omisión y abre cada acción según el rol.
- La API no puede borrar reservas (ni con un error de programación): solo cambiarlas de estado.
- Quitar el acceso a una persona (inactiva) tiene efecto inmediato aunque su sesión siga abierta.
- Exportar clientes y ver ventas totales: solo dueños (y administradores, si los hay).
