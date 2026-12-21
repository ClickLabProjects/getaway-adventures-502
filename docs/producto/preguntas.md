# Preguntas abiertas

Ronda 2 · 2026-12-21. Al responder basta con "P-n: sí / no / otro valor". Las respuestas pasan a `decisiones.md`.

**Cambios desde la ronda 1b:** la agencia respondió el cuestionario el 2026-12-18. Quedaron resueltas (expresamente o
por defecto) P-12, P-15, P-18, P-20, P-21, P-22, P-24, P-25, P-26 y P-28 (ver D-40 a D-66). Las demás preguntas a la
agencia se resolvieron **en parte** y lo que falta se convirtió en **9 aclaraciones** (`aclaraciones-ronda-2.md`,
A-1 a A-9), que reemplazan a P-1..P-10, P-14, P-17, P-19 y P-27. Se agregan P-29 a P-31 y P-A12 a P-A19.

## Las 5 más urgentes (bloquean la Fase 1)
1. **A-1 · Anticipo 25 % o 30 %** (agencia): la agencia escribió los dos números; sin él no hay comprobante ni texto de pago.
2. **A-4 · Cuánto se devuelve si cancela el turista** (agencia): el límite de 48 h está decidido, pero no qué se devuelve antes y después.
3. **A-9 · Datos para publicar** (agencia): correo de avisos, dominio, dirección de la oficina, razón social y NIT, cuenta bancaria y personas del panel. Sin el correo y el dominio no hay avisos (bloqueante 3 del informe).
4. **A-2 · "3 horas" de noche y plazo para pagar el anticipo** (agencia) + **P-A13** (arquitecto): define el modelo de estados de la reserva.
5. **P-11 · Pago con tarjeta en el sitio: ¿en qué fase y está en lo vendido?** (dueño): la agencia lo pidió (D-52); es el mayor cambio de alcance.

Siguen de cerca: A-7 (precio del acompañante en Pacaya ATV y cierre de los ATV) y A-3 (4 o 5 personas por reserva).

---

## Para el cliente (la agencia)

Las preguntas vigentes para la agencia están redactadas para ella en **`aclaraciones-ronda-2.md`**:

| Aclaración | Reemplaza | Tema | Bloquea |
|---|---|---|---|
| A-1 | P-2, P-7 | Anticipo 25 % o 30 % | R32, H-PAG-1, H-POL-2, H-NOT-2 |
| A-2 | P-5, P-7 | 3 h de noche; plazo para pagar el anticipo tras confirmar | R21, R21b, H-RES-4, H-RES-18 |
| A-3 | P-4, P-27 | ¿4 o 5 personas por reserva? ¿tope de pendientes por salida? | R9, R10b |
| A-4 | P-1 | Reembolso cuando cancela el turista; desde cuándo se cuentan las 48 h | R27, H-POL-1, H-RES-11 |
| A-5 | P-8 | Recargo por cambio de fecha tardío; cambios gratis | R25, H-RES-10 |
| A-6 | P-6 | Offroad 4x4: precio en USD, cupo 30, hora de regreso | R12b, `tours.md` |
| A-7 | P-3, P-6, P-14 | ATV: acompañante de Pacaya, cierre "un día antes", edad, punto de Pacaya | R2, R14, H-RES-9, H-CAT-5 |
| A-8 | P-19 | Pago con tarjeta: cuándo, proveedor, comisión | R30, R34b, H-PAG-6, H-PAG-7 |
| A-9 | P-9, P-10, P-14, P-17 | Correo de avisos, dominio, oficina, datos legales, cuenta bancaria, personas del panel | H-NOT-1, H-NOT-2, H-POL-3, H-CAT-4, H-CTA-1 |

Otras preguntas a la agencia (no urgentes, no van en las aclaraciones):

**P-31 · ¿Quién puede dar una cortesía (100 %)?** (nueva)
- Por qué importa: la agencia dijo que la cortesía "únicamente deberá ser confirmada por alguien de nuestro staff" (D-59). Una cortesía es dinero que no entra.
- Bloquea: H-PRO-8 (quién ve el botón).
- Recomendación: solo dueños y administradores; quien atiende reservas puede pedirla, no darla. Si en la Fase 1 solo usan el panel los dueños, se puede lanzar así y preguntarlo después.

## Para el dueño del proyecto

**P-11 · Pago con tarjeta en el sitio: ¿está en lo vendido y en qué fase?** (actualizada)
- Por qué importa: la agencia lo pidió expresamente (D-52), pero también pidió confirmar el cupo antes de cobrar (D-43). Encaja como **enlace de pago del anticipo que se envía al confirmar**, no como pago al reservar. Requiere contrato de la agencia con un proveedor de cobros y comisión por pago.
- Bloquea: el plan de Fase 1 o 2 (H-PAG-6, H-PAG-7) y su presupuesto.
- Recomendación: lanzar la Fase 1 con registro manual del anticipo (lo que la agencia ya hace) y entregar el enlace de pago con tarjeta como **primera entrega de la Fase 2**, en cuanto la agencia tenga contrato con el proveedor (A-8 b). Si la agencia lo exige desde el primer día, la salida a producción se retrasa por el contrato con el proveedor, no por el desarrollo.

**P-13 · Cuenta de AWS: a nombre de quién y quién paga**
- Por qué importa: los datos de los turistas viven ahí; los ≈ 25-30 USD/mes (D-19) deben tener un responsable.
- Bloquea: la salida a producción.
- Recomendación: cuenta a nombre de la agencia o facturada a ella, con acceso administrado por el dueño del proyecto.

**P-16 · Alcance contratado** (actualizada)
- Por qué importa: las respuestas suman trabajo que no estaba en el borrador de Fase 1: dos salidas el mismo día (D-49), cierre a hora fija del día anterior (P-A12), casilla de factura (D-53), cortesía manual (D-59), recargo por cambio tardío (D-55), confirmación por correo del consentimiento (D-61) y pago con tarjeta (D-52).
- Bloquea: confirmar `fases.md` y `modulos.md`.
- Recomendación: los cinco primeros entran en Fase 1 (son pequeños y la agencia los necesita para operar); el pago con tarjeta y el recargo automático, en Fase 2 (ver `fases.md`).

**P-23 · ¿El sistema servirá a otras agencias en los próximos 12 meses?**
- Por qué importa: si sí, cada dato debe separarse por empresa desde el inicio.
- Bloquea: diseño de la base antes de la Fase 1.
- Recomendación: si no hay un plan concreto, no hacerlo.

**P-29 · Tope de 5 por reserva en los tours ATV: ¿personas o cuatrimotos?** (nueva)
- Por qué importa: el cupo de los ATV se cuenta en cuatrimotos (D-48) y el tope de la agencia habla de "personas" (D-40). 5 personas pueden ser 3 cuatrimotos (3 conductores + 2 acompañantes).
- Bloquea: H-RES-3 y H-RES-9 en los ATV.
- Recomendación: contar **personas** (conductores + acompañantes), como lo dijo la agencia; es lo que el turista entiende.

**P-30 · Valores que se cargan si las aclaraciones no llegan antes del lanzamiento** (nueva)
- Por qué importa: el sitio no puede salir sin un % de anticipo, un cierre para los ATV ni una política de reembolso escrita.
- Bloquea: la carga de datos de producción.
- Recomendación (solo si la agencia no responde a tiempo, y avisándole): anticipo **30 %** (lo aceptó con "está perfecto" en la 3.1 y era la propuesta); cierre de ATV **24 h**; Atitlán **11 h**; política: con 48 h o más, reembolso total del anticipo o cambio de fecha; con menos, se pierde el anticipo; tope de pendientes 60 %; vencimiento **3 h** sin pausa nocturna. Pacaya ATV no se publica hasta tener el precio del acompañante.

## Para el arquitecto

### Abiertas
**P-A10 · Dos horarios el mismo día en un tour** (actualizada): la agencia confirmó dos salidas diarias de Pueblos ATV, cada una con su cupo (D-49). La base guarda una hora por tour y una salida por tour y día (`salidas_tour_id_fecha_key`). ¿Hora por salida (recomendado) o dos tours? (Bloquea H-CAT-8 y H-RES-1 para ese tour.)

**P-A11 · Pendiente que llega al corte antes de vencer:** con 3 h de vencimiento casi no ocurre, pero sigue posible (reserva a las 6:59 pm con cierre a las 7 pm). ¿Lo hace el proceso que marca vencidas?

**P-A12 · Cierre "hasta las X del día anterior"** (nueva): la agencia piensa el cierre como una hora fija del día anterior. Atitlán (5:30 am, cierre 7 pm) da 10 h 30 min, que `tours.horas_corte` (entero) no guarda. ¿Horas de corte en minutos, o una "hora de cierre del día anterior" opcional por tour? Recomendación de producto: la segunda, porque es como la agencia lo dice y lo escribiría en el panel.

**P-A13 · Plazo para pagar el anticipo después de confirmar** (nueva): hoy solo `pendiente` vence; una `confirmada` sin anticipo retiene cupo para siempre. Si la agencia fija un plazo (A-2 b), ¿vencimiento también para `confirmada` sin pagos, o un estado nuevo?

**P-A14 · Reloj detenido de noche** (nueva, depende de A-2 a): si la agencia pide que las reservas de la noche no venzan antes de que abra, el vencimiento deja de ser "creación + N horas". ¿Cómo se configura un horario de atención?

**P-A15 · Cortesía y tope de códigos** (nueva): la cortesía del 100 % pasa a ser un descuento manual del personal sobre una reserva (con quién, cuándo y motivo), no un código (D-59). Los códigos quedan con un máximo del 50 % (hoy el CHECK permite 100). ¿CHECK en la base o regla en la API? ¿Cómo convive con `promo_id` y `descuento_q`?

**P-A16 · Recargos y cargos extra en una reserva** (nueva): el recargo por cambio de fecha tardío (D-55) es un cargo que sube el total después de creada la reserva. ¿Línea de cargo dentro del modelo de tarifas y líneas (D-34)?

**P-A17 · Enlace de pago del anticipo con tarjeta** (nueva, depende de P-11 y A-8): flujo "la agencia confirma → el turista recibe un enlace → paga → se registra solo". Requisitos: confirmación del proveedor que no dependa del navegador, sin pagos dobles, pago que llega después de vencida la reserva.

**P-A18 · Precio fijo en dólares** (nueva, depende de A-6): si los USD 300 del Offroad son un precio fijo, el tour necesita un precio en USD además del de quetzales, y el pago en dólares no se convierte al tipo de cambio del día.

**P-A19 · Valores nuevos en `ga.configuracion`** (nueva): el % de anticipo y las 48 h de cancelación son valores del negocio que deberían cambiarse sin programar, pero el CHECK de claves de `ga.configuracion` solo admite las 5 actuales. Confirmar que se agregan con una migración nueva (y sus rangos: anticipo 0-100, horas 0-168).

### Resueltas (ronda 1b)
P-A1 a P-A9: ver D-20 a D-37.
