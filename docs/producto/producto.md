# Producto: Getaway Adventures 502

Ronda 2 · 2026-12-21 · Autor: product-owner. Etiquetas: `[ACTUAL]` existe en el código, `[PROPUESTA]` falta
confirmar, `[DECIDIDO]` confirmado por el cliente o el dueño del proyecto.

## Visión (5 líneas)
1. Que un turista, desde su celular y en inglés o español, encuentre un tour, vea fechas con cupo y aparte su lugar en minutos.
2. Que reciba al instante un comprobante claro con lo que reservó, cuánto paga, cómo paga y qué pasa si cancela.
3. Que la agencia se entere de cada reserva en el momento, confirme el cupo en pocas horas, cobre el anticipo y registre cada pago sin hojas sueltas.
4. Que el dueño vea en un tablero cuánto vende, cuánto ha cobrado y qué salidas se están llenando.
5. Que la base de clientes sirva para volver a venderles, respetando su consentimiento y su privacidad.

## A quién sirve
| Quién | Qué necesita |
|---|---|
| Turista (mayormente extranjero, reserva desde el celular, a veces ya en Antigua) | Saber qué incluye el tour, precio total sin sorpresas, apartar fecha rápido, confianza (políticas, comprobante). |
| Personal de la agencia (atiende WhatsApp, confirma, cobra) | Enterarse de cada reserva, confirmarla, cobrarla, moverla de fecha, cancelarla. |
| Dueño de la agencia | Ventas, cobros, ocupación, rendimiento de promociones, base de clientes para marketing. |
| Guía / operador del tour [PROPUESTA] | Lista de viajeros de su salida (nombre, teléfono, notas, punto de recogida). |

## Problema que resuelve
Hoy la agencia vende **solo** por Instagram y WhatsApp, a mano (el sitio actual no ha recibido reservas reales, D-44): precios y disponibilidad se responden uno por uno, los cupos
se llevan de memoria o en papel y se pierden ventas fuera de horario. El sitio da un catálogo bilingüe con cupo en
tiempo real y un registro único de reservas y clientes. `[ACTUAL]`

## Cómo gana dinero la agencia
- Venta de tours por persona o por cuatrimoto (precios en quetzales: de Q450 a Q2,250 por persona; ATV Q600-Q850 por conductor + acompañante; ver `tours.md`). `[DECIDIDO]` (D-47, D-48)
- Precios especiales por fecha (salidas con precio propio) y promociones con código de descuento. `[ACTUAL]`
- **Anticipo** (% definido por cada tour; 25 % si el tour no tiene el suyo, D-67) que se cobra después de que la agencia confirma el cupo; saldo el día del tour.
  Efectivo en quetzales o dólares, transferencia, depósito, tarjeta en oficina o enlace de pago. `[DECIDIDO]` (D-43, D-51)
- Pago del anticipo **con tarjeta en el sitio**: la agencia lo quiere (D-52); es Fase 2 y un requerimiento adicional fuera del alcance contratado, con cotización aparte (D-73).
- Acompañante opcional en ATV (Pueblos Q300; Pacaya aplazado, D-72) y, más adelante, tours privados. `[DECIDIDO por defecto]` (D-48) / `[PROPUESTA]`
- Cambios de fecha tardíos con recargo (monto por definir, A-5). `[DECIDIDO]` (D-55)

## Estado actual en una frase
Catálogo, reserva sin pago, panel de administración (dashboard, reservaciones, tours y salidas, promociones,
clientes) y sitio bilingüe ya existen sobre Supabase, pero **esa versión no se lanza** (D-18): el producto se lleva a
una plataforma propia (API + PostgreSQL en AWS Lightsail, login con Cognito, correos con SES; ≈ 25-30 USD/mes, D-19).
La base nueva ya protege el cupo, usa hora de Guatemala, vence pendientes, cierra cada tour a su hora de corte y evita
reservas duplicadas. Faltan avisos, comprobante, políticas, anticipo y pagos registrados, la gestión completa de una
reserva y cargar los datos reales que dio la agencia el 2026-12-18 (`tours.md`, `impacto-ronda-2.md`).
Ver `fases.md`.
