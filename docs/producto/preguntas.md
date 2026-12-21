# Preguntas abiertas

Ronda 2b · 2026-12-21. Al responder basta con "P-n: sí / no / otro valor". Las respuestas pasan a `decisiones.md`.

**Cambios desde la ronda 2:** el dueño del proyecto respondió las aclaraciones en nombre de la agencia (D-67 a D-75) y el
líder técnico decidió construir ya cuatro cambios (D-76 a D-79).
- **Resueltas:** A-1 en lo principal (anticipo por tour), A-2 a (reloj detenido de noche), A-3 (4 personas), A-7 b
  (cierre ATV a las 7 pm), A-8 (tarjeta = Fase 2 aparte), A-9 b (dominio por el equipo técnico), **P-11** (D-73),
  **P-A10** (D-76), **P-A12** (D-71), **P-A14** en lo de producto (D-68).
- **Siguen abiertas:** A-2 b, A-4 (a propósito), A-5, A-6, A-7 a, c, d (aplazadas), A-9 a, c, d, e, f.
- **Nuevas:** P-32, P-33, P-34 y P-A20, P-A21. **Vuelve:** P-27 (ya no forma parte de A-3).

## Las 5 más urgentes (bloquean la Fase 1)
1. **A-4 · Cuánto se devuelve si cancela el turista** (agencia, abierta a propósito): sin esto no hay política de
   cancelación escrita completa (bloqueante del informe) ni monto a reembolsar en el panel.
2. **A-9 a, c, d, e, f · Datos para publicar** (agencia): correo de avisos, dirección de la oficina, razón social y NIT,
   cuenta bancaria y personas del panel. Sin el correo no hay avisos (bloqueante 3 del informe).
3. **A-2 b · Plazo para pagar el anticipo después de confirmar** (agencia) + **P-A13** (arquitecto): hoy una reserva
   confirmada sin anticipo retiene el lugar para siempre.
4. **P-13 · Cuenta de AWS y dominio** (dueño): el dominio ahora lo consigue el equipo técnico (D-74); sin cuenta ni
   dominio no hay correos verificados ni sitio publicado.
5. **P-32 y P-33 · Confirmar el 25 % de anticipo y el horario de atención 8:00-20:00** (agencia): son valores
   provisionales que el turista verá en el sitio y que deciden cuándo vence su reserva.

Siguen de cerca: A-5 (recargo por cambio tardío), A-7 a (acompañante de Pacaya; mientras, Pacaya se vende sin
acompañante en línea) y A-6 (Offroad en dólares, cupo y regreso).

---

## Para el cliente (la agencia)

Las aclaraciones vigentes están en **`aclaraciones-ronda-2.md`** (cada punto marcado resuelto o abierto):

| Aclaración | Estado | Tema | Bloquea |
|---|---|---|---|
| A-2 b | Abierta | Plazo para pagar el anticipo tras confirmar | R21b, H-RES-18, H-NOT-3, H-OPE-3 |
| A-4 | Abierta (a propósito, D-75) | Reembolso cuando cancela el turista; desde cuándo se cuentan las 48 h; elección si cancela la agencia | R27, H-POL-1, H-RES-11, H-RES-14, H-PAG-4 |
| A-5 | Abierta | Recargo por cambio de fecha tardío; cuántos cambios gratis | R25, H-RES-10 |
| A-6 | Abierta | Offroad 4x4: precio en USD, cupo 30, hora de regreso | R12b, H-CAT-5, H-PAG-3, `tours.md` |
| A-7 a, c | Abierta, aplazada (D-72) | Precio del acompañante en Pacaya ATV; niños y edad mínima | R14, H-RES-9, H-CAT-5 |
| A-7 d | Abierta, aplazada (D-72) | Punto de encuentro de Pacaya ATV; instrucciones del viaje | H-CAT-4 |
| A-9 a, c, d, e, f | Abierta | Correo de avisos, oficina, datos legales, cuenta bancaria, personas del panel | H-NOT-1, H-NOT-2, H-POL-3, H-CAT-4, H-PAG-1, H-CTA-1 |

Preguntas nuevas que salen de las respuestas (se pueden mandar a la agencia junto con lo anterior):

**P-32 · Anticipo: ¿25 % en todos los tours?** (nueva)
- Por qué importa: el dueño decidió que el % se define por tour, con 25 % si el tour no tiene el suyo (D-67). El 25 % es
  provisional y la agencia había escrito también 30 %.
- Bloquea: el texto de pago (H-POL-2, H-PAG-1) y la carga de datos; no bloquea la construcción.
- Recomendación: preguntar "¿Cobramos 25 % en todos los tours, o algún tour lleva otro % o ninguno?". Si no responde
  antes del lanzamiento, 25 % en todos.

**P-33 · Horario de atención real** (nueva)
- Por qué importa: el plazo de 3 h de una reserva solo corre dentro de ese horario (D-68); hoy se usa 8:00 a 20:00
  provisional. Además: ¿atienden igual sábados, domingos y feriados? Y con el cierre a las 7 pm del día anterior, una
  reserva de las 6:59 pm puede quedar sin confirmar hasta la mañana del tour (ver P-A11): ¿la confirman antes de salir?
- Bloquea: el valor de `hora_inicio_atencion` y `hora_fin_atencion` y el texto "te confirmamos en pocas horas".
- Recomendación: el mismo horario todos los días; si los domingos no atienden, decirlo ahora (cambia el cálculo).

**P-27 · % máximo del cupo que pueden retener las reservas sin confirmar** (vuelve; antes dentro de A-3)
- Por qué importa: hoy es 60 % (D-39). La frase "a partir de pasadas 4 personas" se resolvió como el máximo por
  reserva (D-69), así que este tope no tiene respuesta de la agencia.
- Bloquea: nada para lanzar (ya funciona con 60 %).
- Recomendación: mantener 60 % y revisarlo después del primer mes con datos reales.

**P-31 · ¿Quién puede dar una cortesía (100 %)?**
- Por qué importa: la agencia dijo que la cortesía "únicamente deberá ser confirmada por alguien de nuestro staff" (D-59). Una cortesía es dinero que no entra.
- Bloquea: H-PRO-8 (quién ve el botón).
- Recomendación: solo dueños y administradores; quien atiende reservas puede pedirla, no darla. Si en la Fase 1 solo usan el panel los dueños, se puede lanzar así y preguntarlo después.

## Para el dueño del proyecto

**P-13 · Cuenta de AWS y dominio: a nombre de quién y quién paga** (actualizada)
- Por qué importa: los datos de los turistas viven ahí; los ≈ 25-30 USD/mes (D-19) y el dominio deben
  tener un responsable. El dominio lo busca el equipo técnico (D-74), pero debe quedar a nombre de la agencia o con
  traspaso acordado.
- Bloquea: la salida a producción (sitio, correos verificados en SES).
- Recomendación: cuenta y dominio a nombre de la agencia o facturados a ella, administrados por el equipo técnico.
  Proponer a la agencia 2-3 nombres de dominio para que elija.

**P-16 · Alcance contratado** (actualizada)
- Por qué importa: el pago con tarjeta ya quedó fuera (D-73). Sigue sumando trabajo a la Fase 1: dos salidas el mismo día
  (en construcción), casilla de factura (en construcción), motivo de cancelación (en construcción), tope de códigos (en
  construcción), cierre a hora fija, reloj detenido de noche, anticipo por tour, máximo por tour, cortesía manual y
  confirmación por correo del consentimiento.
- Bloquea: confirmar `fases.md` y `modulos.md`.
- Recomendación: todo eso en Fase 1 (son pequeños y la agencia los necesita para operar), salvo la cortesía manual y la
  confirmación del consentimiento, que pueden ir como "debería". Recargo automático: Fase 2.

**P-23 · ¿El sistema servirá a otras agencias en los próximos 12 meses?**
- Por qué importa: si sí, cada dato debe separarse por empresa desde el inicio.
- Bloquea: diseño de la base antes de la Fase 1.
- Recomendación: si no hay un plan concreto, no hacerlo.

**P-29 · Tope de 4 por reserva en los tours ATV: ¿personas o cuatrimotos?** (actualizada: 4, D-69)
- Por qué importa: el cupo de los ATV se cuenta en cuatrimotos (D-48) y el tope habla de "personas". 4 personas pueden
  ser 2 cuatrimotos (2 conductores + 2 acompañantes). Ahora cada tour puede tener su propio máximo (D-69), así que se
  podría poner un máximo distinto en los ATV.
- Bloquea: H-RES-3 y H-RES-9 en los ATV.
- Recomendación: contar **personas** (conductores + acompañantes), como lo dijo la agencia.

**P-30 · Valores que se cargan si las aclaraciones no llegan antes del lanzamiento** (actualizada)
- Por qué importa: el sitio no puede salir sin una política de reembolso escrita ni sin datos de contacto.
- Bloquea: la carga de datos de producción.
- Recomendación (solo si la agencia no responde a tiempo, y avisándole): anticipo **25 %** en todos los tours;
  horario de atención 8:00-20:00 todos los días; política: con 48 h o más, reembolso total del anticipo o cambio de
  fecha; con menos, se pierde el anticipo; recargo por cambio tardío: lo decide el personal caso por caso; tope de
  pendientes 60 %; Pacaya ATV sin acompañante en línea; Offroad solo en quetzales.
  Ya **no** hacen falta valores provisionales para los cierres (D-70, D-71) ni para el máximo por reserva (D-69).

**P-34 · Detalles del cálculo del anticipo** (nueva)
- Por qué importa: D-67 fija que el % es por tour y que la reserva guarda una copia, pero no dice: si el % se aplica
  sobre el total con descuento; cómo se redondea; qué pasa con el monto si cambian las personas o la fecha.
- Bloquea: H-RES-18, H-PAG-2 (criterios exactos de pruebas).
- Recomendación (R32b): sobre el total con descuento, redondeo a centavos; si cambian las personas, se recalcula con el %
  guardado; un cambio de fecha conserva % y monto; una cortesía no tiene anticipo.

## Para el arquitecto

### Abiertas
**P-A11 · Pendiente que llega al cierre o a la salida antes de vencer** (actualizada): con el reloj detenido de noche
(D-68) y el cierre a las 7 pm del día anterior (D-71), ya no es un caso raro: una reserva de las 6:59 pm para un tour
de las 7:00 am vence, como tarde, a la hora de salida. Producto ya decidió que nunca vence después de la salida (D-68).
Falta: ¿el proceso que marca vencidas también la marca a la hora de salida? ¿Conviene que venza antes (por ejemplo,
a la hora de inicio de atención del día del tour)? Esto último es decisión de la agencia (P-33).

**P-A13 · Plazo para pagar el anticipo después de confirmar** (sigue, depende de A-2 b): hoy solo `pendiente` vence;
una `confirmada` sin anticipo retiene cupo para siempre. Si la agencia fija un plazo, ¿vencimiento también para
`confirmada` sin pagos, o un estado nuevo? Si el plazo también se detiene de noche, reutilizar el mismo cálculo de D-68.

**P-A15 · Cortesía manual** (actualizada): el tope de los códigos ya está en construcción (D-79). Falta diseñar la
cortesía del 100 % como descuento manual del personal sobre una reserva (quién, cuándo, motivo) y cómo convive con
`promo_id` y `descuento_q`.

**P-A16 · Recargos y cargos extra en una reserva**: el recargo por cambio de fecha tardío (D-55) es un cargo que sube el
total después de creada la reserva. ¿Línea de cargo dentro del modelo de tarifas y líneas (D-34)?

**P-A17 · Enlace de pago del anticipo con tarjeta** (en pausa: requerimiento aparte, D-73). Se retoma solo si la agencia
lo contrata.

**P-A18 · Precio fijo en dólares** (depende de A-6): si los USD 300 del Offroad son un precio fijo, el tour necesita un
precio en USD además del de quetzales, y el pago en dólares no se convierte al tipo de cambio del día.

**P-A19 · Valores nuevos en `ga.configuracion`** (actualizada): claves nuevas que usa el producto: `pct_anticipo_defecto`
(0-100, inicial 25), `hora_inicio_atencion` y `hora_fin_atencion` (0-24, inicial 8 y 20; inicio menor que fin),
`pct_max_descuento_codigo` (0-100, inicial 50; en construcción, D-79) y `horas_limite_cancelacion` (0-168, inicial 48).
Confirmar que se agregan con migración nueva y sus rangos.

**P-A20 · Cierre a hora fija del día anterior** (nueva): ¿cómo convive `tours.cierre_hora_dia_anterior` con
`tours.horas_corte` y `horas_corte_defecto`? Producto propone (R2): manda la hora fija; si no hay, horas de corte del
tour; si no, el valor por defecto. Con varias salidas el mismo día, la hora fija vale para todas. ¿Se impide guardar
ambas a la vez en un tour?

**P-A21 · Parámetros por tour y copia en la reserva** (nueva): `tours.pct_anticipo` (vacío = usa el global) y
`tours.max_personas_web` (vacío = usa el global) y la copia del % y monto del anticipo en la reserva (D-67). ¿La copia
se guarda al crear la reserva (también las del panel) y se recalcula al cambiar personas (P-34)? ¿El máximo por tour
puede ser mayor que el global (producto: sí, hasta 30)?

### Resueltas
- P-A1 a P-A9: ver D-20 a D-37 (ronda 1b).
- P-A10: hora por salida (D-76, en construcción).
- P-A12: hora fija del día anterior por tour (D-71); falta solo el detalle técnico (P-A20).
- P-A14: el reloj se detiene fuera del horario de atención configurable (D-68); el arquitecto decide cómo se calcula.
