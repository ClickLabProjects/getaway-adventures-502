# Fases

Ronda 2 · 2026-12-21. El reparto por fases sigue siendo `[PROPUESTA]` hasta que el dueño confirme el alcance (P-16)
y la fase del pago con tarjeta (P-11). El orden de la Fase 2 lo aceptó la agencia por defecto (D-66).
Criterio: Fase 1 es lo mínimo para vender con confianza y sin riesgo de perder reservas, dinero o datos.

## Fase 1 · Salida a producción (sobre el backend nuevo)
**Por qué:** el informe `docs/revision-pre-produccion.md` marcó 4 bloqueantes; tres afectan directo al negocio
(cupos bloqueables, nadie se entera de las reservas, respaldos) y faltan textos que el turista necesita para confiar.
**El dueño decidió no lanzar la versión actual** (D-18). Con las respuestas de la agencia se agregan a la Fase 1 el
flujo de anticipo, las dos salidas diarias de Pueblos ATV y el tope del 50 % de los códigos.

### Plataforma (prerrequisito) `[DECIDIDO]`
API NestJS + PostgreSQL administrada en Lightsail con respaldos diarios, Cognito, SES, S3, S3 + CloudFront con dominio
propio, Turnstile. Pendiente del dueño: cuenta de AWS (P-13). Pendiente de la agencia: dominio y correos (A-9).

### Producto
| Tema | Historias | Bloqueante del informe | Estado |
|---|---|---|---|
| Anti-abuso: 5 personas por reserva (grupos → WhatsApp), 2 pendientes por contacto, cupo retenido, Turnstile | H-RES-3 | Bloqueante 1 | Base y API hechas; cargar valores (D-40, D-41); 4 o 5 y 60 % (A-3) |
| Vencimiento a las 3 h; vista "Por confirmar" | H-RES-4, H-OPE-3 | Bloqueante 1 | En base; cargar 3 h (D-42); noches (A-2) |
| Aviso al operador, comprobante y correo de confirmación con anticipo | H-NOT-1, H-NOT-2, H-NOT-3, H-RES-7 | Bloqueante 3 | Decidido (D-32, D-57). Falta correo y dominio (A-9) |
| Confirmar cupo → pedir anticipo → registrar pagos (Q, USD, transferencia, depósito, tarjeta en oficina, enlace) | H-RES-18, H-PAG-1..3, H-DSH-3 | — (la agencia exige anticipo) | Decidido (D-43, D-51). % (A-1), plazo (A-2) |
| Políticas: cancelación 48 h, pago, oficina 15 min antes, privacidad, términos; aceptación al reservar | H-POL-1..4, H-RES-8, H-CAT-4 | Importantes 9 y 13 | Decidido en lo esencial (D-50, D-54, D-61). Montos (A-4), datos legales y dirección (A-9) |
| Datos reales de los 7 tours (horas, días, cierres, precios, cupos) | H-CAT-7, H-CAT-8, H-RES-5 | Importante 3 | `tours.md`. Atitlán exacto (P-A12); ATV (A-7); Offroad (A-6) |
| Dos salidas diarias en Pueblos ATV | H-RES-19 | — | Decidido (D-49). Diseño (P-A10) |
| Conductor + acompañante en ATV, cupo en cuatrimotos | H-RES-9, H-CAT-5 | Importante 14 | Decidido por defecto (D-48). Pacaya (A-7) |
| Cambiar fecha (precio y descuento se mantienen; 48 h); cancelar con motivo; reactivar con cupo | H-RES-10..12 | Importantes 1 y 18 | Decidido (D-55, D-56, D-60). Recargo (A-5) |
| Reserva desde el panel (grupos por WhatsApp e Instagram) | H-RES-15 | — | Sube a "debe" (D-40, D-44) |
| Códigos con máximo 50 %; aplicar sin "Apply"; portada sin promociones | H-PRO-1..3, H-PRO-5 | Importantes 2 y 4 | Decidido (D-58, D-59) |
| Reintento sin duplicar; errores de red claros | H-RES-6, H-CAT-3, H-CTA-1 | Importantes 5 y 6 | Duplicados en base; faltan mensajes |
| Consentimiento, baja, anonimizar | H-CLI-2, H-CLI-3, H-CLI-5 | Importantes 7 y 9 | En base; falta baja y anonimizar |
| Panel sobre la API: lista por salida y hora, WhatsApp +502, CSV seguro, páginas | H-OPE-1, 2, 4, 5, H-DSH-2 | Importantes 8, 15, 16 | Decidido (D-22) |
| Login del panel con Cognito y segundo factor | H-CTA-1..4 | Mejoras | Decidido (D-16, D-37). Personas (A-9 f) |
| Permisos por rol (personal sin ventas ni exportar) | H-CTA-5 | — | Decidido por defecto (D-63). **Solo si hay empleados** (A-9 f) |

Deseable en Fase 1 si da el tiempo (debería): historial de cambios (H-RES-13), cancelación masiva (H-RES-14),
casilla "necesito factura" (H-RES-20), cortesía manual (H-PRO-8), reembolsos (H-PAG-4, H-PAG-5), confirmación del
consentimiento por correo (H-CLI-4; obligatoria antes de enviar promociones por correo), aviso de cancelación y cambio (H-NOT-4).

**Antes de lanzar** se cargan los valores de la agencia (5 personas, 2 pendientes, 3 h, 12 h por defecto) y los datos
de `tours.md`. Si las aclaraciones no llegan a tiempo, ver P-30 (valores provisionales). **Pacaya ATV** se publica sin
opción de acompañante (o no se publica) hasta tener su precio (A-7 a).

**Fuera de Fase 1 a propósito:** WhatsApp automático, cuentas de cliente, "Mi reserva", recargo automático por cambio
tardío (en Fase 1 lo registra el personal). **Pago con tarjeta en el sitio:** la agencia lo quiere (D-52); se recomienda
como primera entrega de la Fase 2 (P-11) porque depende de un contrato con un proveedor de cobros que la agencia aún no
tiene, y porque el flujo de la agencia cobra el anticipo **después** de confirmar el cupo (D-43), así que se lanza sin
tarjeta y se agrega sin rehacer nada.

## Fase 2 · Ordenar la operación y cobrar con tarjeta (1 a 3 meses después del lanzamiento)
**Por qué:** cuando haya volumen, el WhatsApp manual no escala y los no-shows cuestan dinero. Orden aceptado por la
agencia (D-66), con el pago con tarjeta adelantado porque lo pidió expresamente (D-52):
1. **Pago del anticipo con tarjeta** por enlace al confirmar, y enlace de pago desde el panel (H-PAG-6, H-PAG-7). Depende de P-11 y A-8.
2. Recordatorio el día anterior (H-NOT-5).
3. Asistencia y no-show (H-OPE-7).
4. "Mi reserva" con enlace al correo: ver, cancelar o pedir cambio hasta 48 h antes (H-RES-16).
5. Resto: resumen diario, aviso de vencimiento (H-NOT-4..6); permisos por rol y usuarios del panel si no entraron en
   Fase 1 (H-CTA-5, H-CTA-6); valores editables desde el panel (H-OPE-9); recargo automático por cambio tardío (P-A16);
   limpieza automática de datos a 3 y 5 años (H-CLI-5); promociones privadas y límite de usos (H-PRO-6, H-PRO-7);
   envíos de marketing desde el sistema (H-CLI-6); políticas editables, qué llevar, FAQ (H-POL-5..7); precio en USD
   del Offroad si A-6 lo pide; WhatsApp automático (proveedor y costo aparte).

## Fase 3 · Crecer y fidelizar
**Por qué:** solo vale la pena con clientes que repiten y con más de un guía.
- Cuentas de cliente vinculadas a reservas previas (H-CTA-7, H-RES-17).
- Vista del guía y asignación de guías (H-OPE-8).
- Reseñas en Google y TripAdvisor y descuento para cliente frecuente (H-RSN-1..3, D-65).
- Posibles: varias agencias (P-23), tours de terceros, otras monedas en el sitio.
