# Fases

Ronda 2b · 2026-12-21. El reparto por fases sigue siendo `[PROPUESTA]` hasta que el dueño confirme el alcance (P-16).
Ya decidido: el pago con tarjeta en el sitio es Fase 2 y requerimiento aparte (D-73). El orden de la Fase 2 lo aceptó
la agencia por defecto (D-66).
Criterio: Fase 1 es lo mínimo para vender con confianza y sin riesgo de perder reservas, dinero o datos.

## Fase 1 · Salida a producción (sobre el backend nuevo)
**Por qué:** el informe `docs/revision-pre-produccion.md` marcó 4 bloqueantes; tres afectan directo al negocio
(cupos bloqueables, nadie se entera de las reservas, respaldos) y faltan textos que el turista necesita para confiar.
**El dueño decidió no lanzar la versión actual** (D-18). Con las respuestas de la agencia se agregan a la Fase 1 el
flujo de anticipo, las dos salidas diarias de Pueblos ATV y el tope del 50 % de los códigos; con las respuestas del
dueño (ronda 2b), el anticipo por tour, el reloj de vencimiento detenido de noche, el máximo de personas por tour y el
cierre a hora fija del día anterior.

### Plataforma (prerrequisito) `[DECIDIDO]`
API NestJS + PostgreSQL administrada en Lightsail con respaldos diarios, Cognito, SES, S3, S3 + CloudFront con dominio
propio, Turnstile. Pendiente del dueño: cuenta de AWS y dominio (P-13; el dominio lo consigue el equipo técnico, D-74). Pendiente de la
agencia: correos y datos de A-9.

### Producto
| Tema | Historias | Bloqueante del informe | Estado |
|---|---|---|---|
| Anti-abuso: 4 personas por reserva con máximo propio por tour (grupos → WhatsApp), 2 pendientes por contacto, cupo retenido, Turnstile | H-RES-3 | Bloqueante 1 | Base y API hechas; cargar 4 (D-69) y 2 (D-41); máximo por tour falta (I-34); 60 % (P-27) |
| Vencimiento a las 3 h de horario de atención (reloj detenido de noche); vista "Por confirmar" | H-RES-4, H-OPE-3 | Bloqueante 1 | En base con 3 h fijas; falta el horario de atención (D-68, I-33); horario real (P-33) |
| Aviso al operador, comprobante y correo de confirmación con anticipo | H-NOT-1, H-NOT-2, H-NOT-3, H-RES-7 | Bloqueante 3 | Decidido (D-32, D-57). Falta correo y dominio (A-9) |
| Confirmar cupo → pedir anticipo (% por tour, 25 % general, copia en la reserva) → registrar pagos (Q, USD, transferencia, depósito, tarjeta en oficina, enlace) | H-RES-18, H-PAG-1..3, H-DSH-3 | — (la agencia exige anticipo) | Decidido (D-43, D-51, D-67). 25 % por confirmar (P-32); plazo para pagar (A-2 b) |
| Políticas: cancelación 48 h, pago, oficina 15 min antes, privacidad, términos; aceptación al reservar | H-POL-1..4, H-RES-8, H-CAT-4 | Importantes 9 y 13 | Decidido en lo esencial (D-50, D-54, D-61). Montos (A-4), datos legales y dirección (A-9) |
| Datos reales de los 7 tours (horas, días, cierres a hora fija del día anterior, precios, cupos) | H-CAT-7, H-CAT-8, H-RES-5 | Importante 3 | `tours.md`. Cierres decididos (D-70, D-71); falta el campo de hora fija (I-35); Offroad (A-6) |
| Dos salidas diarias en Pueblos ATV | H-RES-19 | — | Decidido (D-49, D-76). **En construcción** |
| Conductor + acompañante opcional en ATV, cupo en cuatrimotos | H-RES-9, H-CAT-5 | Importante 14 | Decidido por defecto (D-48, D-72). Pacaya sin acompañante en línea hasta tener precio (A-7 a, aplazada) |
| Cambiar fecha (precio y descuento se mantienen; 48 h); cancelar con motivo; reactivar con cupo | H-RES-10..12 | Importantes 1 y 18 | Decidido (D-55, D-56, D-60). Motivo en construcción (D-78). Recargo (A-5); reembolso (A-4) |
| Reserva desde el panel (grupos por WhatsApp e Instagram) | H-RES-15 | — | Sube a "debe" (D-40, D-44) |
| Códigos con máximo 50 % (configurable); aplicar sin "Apply"; portada sin promociones | H-PRO-1..3, H-PRO-5 | Importantes 2 y 4 | Decidido (D-58, D-59). Tope en construcción (D-79) |
| Casilla "necesito factura" | H-RES-20 | — | Decidido (D-53, D-77). **En construcción** (sube de "debería" a Fase 1 firme) |
| Reintento sin duplicar; errores de red claros | H-RES-6, H-CAT-3, H-CTA-1 | Importantes 5 y 6 | Duplicados en base; faltan mensajes |
| Consentimiento, baja, anonimizar | H-CLI-2, H-CLI-3, H-CLI-5 | Importantes 7 y 9 | En base; falta baja y anonimizar |
| Panel sobre la API: lista por salida y hora, WhatsApp +502, CSV seguro, páginas | H-OPE-1, 2, 4, 5, H-DSH-2 | Importantes 8, 15, 16 | Decidido (D-22) |
| Login del panel con Cognito y segundo factor | H-CTA-1..4 | Mejoras | Decidido (D-16, D-37). Personas (A-9 f) |
| Permisos por rol (personal sin ventas ni exportar) | H-CTA-5 | — | Decidido por defecto (D-63). **Solo si hay empleados** (A-9 f) |

Deseable en Fase 1 si da el tiempo (debería): historial de cambios (H-RES-13), cancelación masiva (H-RES-14),
cortesía manual (H-PRO-8), reembolsos (H-PAG-4, H-PAG-5), confirmación del
consentimiento por correo (H-CLI-4; obligatoria antes de enviar promociones por correo), aviso de cancelación y cambio (H-NOT-4).

**Antes de lanzar** se cargan los valores de la agencia (4 personas, 2 pendientes, 3 h dentro de 8:00-20:00, 12 h por
defecto, anticipo 25 %) y los datos de `tours.md`. Si las aclaraciones no llegan a tiempo, ver P-30 (valores
provisionales). **Pacaya ATV** se publica sin opción de acompañante en línea hasta tener su precio (A-7 a, D-72).

**Fuera de Fase 1 a propósito:** WhatsApp automático, cuentas de cliente, "Mi reserva", recargo automático por cambio
tardío (en Fase 1 lo registra el personal), niños y edad mínima en ATV, instrucciones del viaje (D-72). **Pago con
tarjeta en el sitio:** Fase 2 y **requerimiento adicional fuera del alcance contratado**, con cotización aparte (D-73).
Como la agencia cobra el anticipo **después** de confirmar el cupo (D-43), se lanza sin tarjeta y se puede agregar
sin rehacer nada.

## Fase 2 · Ordenar la operación (1 a 3 meses después del lanzamiento)
**Por qué:** cuando haya volumen, el WhatsApp manual no escala y los no-shows cuestan dinero. Orden aceptado por la
agencia (D-66):
1. Recordatorio el día anterior (H-NOT-5).
2. Asistencia y no-show (H-OPE-7).
3. "Mi reserva" con enlace al correo: ver, cancelar o pedir cambio hasta 48 h antes (H-RES-16).
4. Resto: niños y acompañante de Pacaya, punto de encuentro de Pacaya e instrucciones del viaje (A-7, D-72); resumen diario, aviso de vencimiento (H-NOT-4..6); permisos por rol y usuarios del panel si no entraron en
   Fase 1 (H-CTA-5, H-CTA-6); valores editables desde el panel (H-OPE-9); recargo automático por cambio tardío (P-A16);
   limpieza automática de datos a 3 y 5 años (H-CLI-5); promociones privadas y límite de usos (H-PRO-6, H-PRO-7);
   envíos de marketing desde el sistema (H-CLI-6); políticas editables, qué llevar, FAQ (H-POL-5..7); precio en USD
   del Offroad si A-6 lo pide; WhatsApp automático (proveedor y costo aparte).

**Requerimiento adicional (fuera del alcance contratado, cotización aparte, D-73):** pago del anticipo con tarjeta por
enlace al confirmar y enlace de pago desde el panel (H-PAG-6, H-PAG-7). Si la agencia lo contrata, entra en la Fase 2
en el lugar que acuerden; requiere su contrato con un proveedor de cobros (A-8 b, c).

## Fase 3 · Crecer y fidelizar
**Por qué:** solo vale la pena con clientes que repiten y con más de un guía.
- Cuentas de cliente vinculadas a reservas previas (H-CTA-7, H-RES-17).
- Vista del guía y asignación de guías (H-OPE-8).
- Reseñas en Google y TripAdvisor y descuento para cliente frecuente (H-RSN-1..3, D-65).
- Posibles: varias agencias (P-23), tours de terceros, otras monedas en el sitio.
