# Módulos

Ronda 2b · 2026-12-21. El conjunto de módulos sigue siendo `[PROPUESTA]` hasta que el dueño confirme el alcance (P-16).

**Plataforma (D-13 a D-22):** el sitio y el panel hablan con una **API propia** (NestJS) sobre PostgreSQL en AWS
Lightsail; login del panel con Cognito, correos con SES, imágenes en S3, sitio en S3 + CloudFront. **No se lanza la
versión actual** (D-18). "Existe" significa "existe en el sitio actual y hay que llevarlo a la API".

**Cambios de la ronda 2 (respuestas de la agencia, D-40 a D-66):** el catálogo recibe datos reales (`tours.md`) y dos
salidas el mismo día en Pueblos ATV; Reservas incorpora el flujo "la agencia confirma el cupo y luego cobra el anticipo",
el plazo de 3 h y la política de 48 h; Pagos pasa a ser imprescindible en Fase 1 (hay anticipo) y la agencia pide
**pago con tarjeta en el sitio** (Fase 2 y requerimiento aparte, D-73); Promociones agrega la cortesía manual y el tope del 50 %.
**Ronda 2b (D-67 a D-80):** anticipo por tour, reloj de vencimiento detenido de noche, máximo de personas por tour,
cierre a hora fija del día anterior; en construcción: hora por salida, casilla de factura, motivo de cancelación y tope
configurable de códigos.
El detalle de qué cambia en lo ya construido está en `impacto-ronda-2.md`.

| Código | Módulo | Estado | Fase principal | Historias |
|---|---|---|---|---|
| CAT | Catálogo de tours y salidas | existe (pasar a la API) · falta hora por salida | 1 | `historias/catalogo.md` |
| RES | Reservas | parcial (reglas clave ya en la base nueva) | 1 · 2 | `historias/reservas.md` |
| PAG | Pagos y anticipos | nuevo | 1 (registro manual del anticipo) · 2 (tarjeta en el sitio, requerimiento aparte, D-73) | `historias/pagos.md` |
| NOT | Notificaciones y comprobantes | nuevo | 1 · 2 | `historias/notificaciones.md` |
| CTA | Cuentas e inicio de sesión | parcial (roles ya en la base nueva) | 1 · 2 · 3 | `historias/cuentas.md` |
| OPE | Panel de operación | parcial | 1 · 2 · 3 | `historias/operacion.md` |
| DSH | Dashboard | existe (pasar a la API) | 1 · 2 | `historias/dashboard.md` |
| PRO | Promociones | existe (alcance corregido en la base) | 1 · 2 | `historias/promociones.md` |
| CLI | Clientes y marketing | parcial (consentimiento ya en la base) | 1 · 2 | `historias/clientes.md` |
| POL | Contenido y políticas | nuevo | 1 · 2 | `historias/politicas.md` |
| RSN | Reseñas y fidelización | nuevo | 3 | `historias/resenas.md` |

Módulos con trabajo en cada fase: **Fase 1: 10** (todos menos RSN) · **Fase 2: 10** (lo nuevo: pago con tarjeta,
"Mi reserva", recordatorio, asistencia, usuarios del panel, valores editables) · **Fase 3: 4** (CTA cuentas de cliente,
OPE vista del guía, PRO privadas por cliente, RSN).

---

## CAT · Catálogo de tours y salidas
- **Objetivo:** mostrar cada tour con fotos, qué incluye, hora de salida, punto de encuentro, precio y fechas con cupo, en EN/ES.
- **Roles:** visitante (ve), dueño y administrador (crean, editan, dan de baja), personal (abre y cierra fechas, cupo).
- **Estado:** existe `[ACTUAL]`. En la base nueva: hora de salida y horas de corte por tour, cupo que no baja de lo
  vendido, hora de Guatemala `[DECIDIDO]`. Datos de la agencia en `tours.md` `[DECIDIDO]` (D-45 a D-50).
- **Falta:** leer desde la API; cargar los datos reales (Offroad Q2,250, 7:00 am, lunes a jueves; cupos 40 y 30; cierres);
  **dos salidas el mismo día** para Pueblos ATV (en construcción, D-76); cierre a hora fija del día anterior (D-71);
  máximo de personas y % de anticipo por tour (D-67, D-69); tarifa de
  acompañante y cupo en cuatrimotos (D-34, D-48); punto de encuentro en la oficina con mapa (D-50); vista previa en WhatsApp (D-21).
- **Depende de:** POL (textos), plataforma (API, S3). **Bloqueado en parte por:** A-6, A-7 a (aplazada), A-9 c.
- **Fase:** 1; 2 (tours privados, días de operación guardados por tour, precio en USD si A-6 lo pide).

## RES · Reservas
- **Objetivo:** que el turista aparte su lugar y la agencia lo confirme, lo cobre y lo gestione de principio a fin.
- **Roles:** visitante (crea), personal/administrador/dueño (confirman y gestionan), sistema (libera pendientes a las 3 h).
- **Estado:** parcial. Base nueva: cupo protegido, `vencida` con plazo, corte por tour, duplicados, límites
  configurables, tope de cupo retenido `[DECIDIDO]`; la API ya crea reservas con esos límites.
- **Falta:** cargar los valores (4 personas, 3 h de atención); reloj detenido de noche (D-68); confirmar cupo → pedir anticipo con copia del % (D-43, D-67); elegir horario
  (D-49); conductor y acompañante (D-48); casilla de factura (D-53); cambiar fecha manteniendo precio y descuento (D-55,
  D-60); cancelar con motivo (D-56) y monto a reembolsar según la política (D-54); historial; reserva desde el panel.
- **Depende de:** CAT, NOT, POL, PAG. **Bloqueado en parte por:** A-2 b, A-4, A-5.
- **Fase:** 1; 2 ("Mi reserva" por enlace al correo).

## PAG · Pagos y anticipos
- **Objetivo:** saber cuánto debe cada reserva, cuánto pagó, cómo y cuándo; cobrar el anticipo con tarjeta desde el sitio.
- **Roles:** personal (registra pagos), dueño/administrador (reembolsos, correcciones), turista (paga anticipo con tarjeta, F2).
- **Estado:** nuevo. Hoy solo existe el estado `pagada`, sin monto ni método `[ACTUAL]`. Modelo decidido (D-33).
  **La agencia pide anticipo** (D-51) que se cobra después de confirmar el cupo (D-43), y **quiere pago con tarjeta en
  el sitio** (D-52).
- **Fase:** 1 = registrar anticipo y saldo a mano (efectivo Q/USD, transferencia, depósito, tarjeta en oficina, enlace),
  mostrar el anticipo en sitio y correos; 2 = enlace de pago del anticipo con tarjeta al confirmar, **solo si la agencia
  contrata ese requerimiento adicional** (D-73).
- **Depende de:** RES, POL, NOT; para la tarjeta, proveedor de cobros y contrato de la agencia.

## NOT · Notificaciones y comprobantes
- **Objetivo:** que nadie dependa de abrir el panel: aviso inmediato al operador, comprobante y confirmación al turista.
- **Roles:** sistema (envía), dueño (define destinatarios), turista y personal (reciben).
- **Estado:** nuevo. Decidido: correo con SES, cola y reintentos (D-17, D-32); avisos al correo principal de la agencia
  y comprobante desde reservas@ de su dominio (D-57). **Con 3 h para confirmar, el aviso inmediato es crítico.**
- **Fase:** 1 = aviso al operador, comprobante "pendiente" y correo "tu lugar está confirmado, paga el anticipo"
  (sube a "debe" por D-43); 2 = recordatorio (primera mejora, D-66), avisos de cambio y vencimiento, resumen diario.
- **Depende de:** RES, POL. **Bloqueado por:** A-9 a, b (correo y dominio).

## CTA · Cuentas e inicio de sesión
- **Objetivo:** que cada persona entre con el nivel de acceso que le corresponde.
- **Estado:** parcial. Decidido: Cognito, sin registro público, segundo factor (D-16, D-37); permisos por rol (D-63).
- **Fase:** 1 = login del panel, recuperar contraseña, alta por el equipo técnico; permisos por rol **si hay empleados**
  (A-9 f); 2 = pantalla de usuarios para el dueño, "Mi reserva" (D-35); 3 = cuentas de cliente.

## OPE · Panel de operación
- **Objetivo:** el trabajo diario: qué vence pronto, qué sale hoy y mañana, quién va, quién no ha pagado el anticipo.
- **Roles:** personal, administrador, dueño; guía (F3).
- **Estado:** parcial `[ACTUAL]`. Páginas de resultados en el servidor (D-22).
- **Falta:** vista "Por confirmar" ordenada por vencimiento (sube a "debe" por las 3 h), vista "Esperando anticipo",
  lista de viajeros por salida y hora, plantilla de WhatsApp con el anticipo; asistencia (F2); valores editables (F2); guía (F3).
- **Fase:** 1 · 2 · 3.

## DSH · Dashboard
- **Objetivo:** ventas, cobrado, anticipos por cobrar, ocupación y promociones de un vistazo.
- **Estado:** existe `[ACTUAL]`; cifras en el servidor (D-22). El personal solo ve ocupación (D-63).
- **Falta:** "cobrado" desde los pagos reales; anticipos por cobrar; cortesías aparte.
- **Fase:** 1; 2 (no-show, origen, idioma).

## PRO · Promociones
- **Objetivo:** atraer reservas con descuentos visibles o por código; regalar cortesías controladas.
- **Estado:** existe `[ACTUAL]`; alcance por tour o "todos" en la base (D-29). **La agencia no tiene promociones al
  lanzar** (D-58): no se carga ninguna.
- **Falta:** tope del 50 % para códigos (hoy se permite 100 %, D-59); cortesía del 100 % aplicada por el personal a una
  reserva (H-PRO-8, P-31, P-A15); aplicar el código sin "Apply"; portada sin promociones.
- **Fase:** 1; 2 (privadas, límite de usos, monto fijo).

## CLI · Clientes y marketing
- **Objetivo:** base de clientes para volver a venderles, con consentimiento válido.
- **Estado:** parcial `[ACTUAL]`. Consentimiento como historial y bajas que solo revierte el personal (D-30, D-38, D-62).
  Conservar 5 años y 3 años; confirmación por correo (D-61). No se migran clientes (D-44).
- **Falta:** confirmación por correo, baja con un clic, anonimizar a petición, exportación solo para dueños.
- **Fase:** 1; 2 (envíos desde el sistema, limpieza automática a 3 y 5 años).

## POL · Contenido y políticas
- **Objetivo:** que el turista sepa antes de reservar cómo paga, qué pasa si cancela, dónde se presenta y cómo se usan sus datos.
- **Estado:** nuevo. El equipo redacta en ES/EN y la agencia aprueba (D-64). Políticas con versiones (D-36).
  Contenido decidido: cancelación con 48 h y reglas de clima (D-54), anticipo después de confirmar (D-43, D-51),
  oficina 15 min antes (D-50), plazos de datos (D-61).
- **Fase:** 1 (cancelación, pago, punto de encuentro, privacidad, términos); 2 (editar desde el panel, qué llevar, FAQ).
- **Bloqueado en parte por:** A-4, A-9 c, d, e (y confirmar el 25 % de anticipo, P-32).

## RSN · Reseñas y fidelización
- **Objetivo:** pedir reseña en Google y TripAdvisor después del tour (D-65), mostrarlas y premiar al que vuelve.
- **Estado:** nuevo. **Fase:** 3. **Depende de:** NOT, CLI, OPE (asistencia).
