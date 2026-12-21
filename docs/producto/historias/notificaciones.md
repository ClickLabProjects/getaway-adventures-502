# Historias · NOT · Notificaciones y comprobantes

Ronda 1b · 2026-11-24: los correos salen por Amazon SES desde una cola con reintentos (D-17, D-32). WhatsApp
automático no entra en Fase 1: el personal escribe al turista por WhatsApp a mano con el botón de H-OPE-4.
Ronda 2 · 2026-12-21: avisos al correo principal de la agencia y comprobante desde reservas@ de su dominio (D-57;
faltan correo y dominio, A-9); WhatsApp 5633-3618. Con 3 h para confirmar (D-42), el aviso inmediato es crítico.

### H-NOT-1: aviso inmediato al operador
Como personal quiero enterarme al instante de cada reserva nueva sin tener el panel abierto.
Criterios de aceptación:
- Dado una reserva nueva, cuando se crea, entonces en menos de 2 minutos llega un correo a la dirección de avisos de la agencia (A-9 a) con código, tour, fecha y hora de salida, personas (conductores y acompañantes en ATV), total, nombre, teléfono con enlace a WhatsApp, notas, "necesita factura" y **hora a la que vence si no se confirma** (3 h).
- Dado que el servicio de envío falla, cuando se crea la reserva, entonces la reserva se crea igual y el aviso se reintenta; si sigue fallando, queda marcado en el panel como "aviso no enviado".
- Dado una reserva creada desde el panel, cuando se crea, entonces no se avisa al operador (ya lo sabe).
- Dado que el correo de avisos tiene varios destinatarios, cuando se crea una reserva, entonces llega a todos.
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (correo con reintentos D-32; destinatario D-57) · dirección [PROPUESTA] (A-9 a)

### H-NOT-2: comprobante por correo al turista
Como visitante quiero un correo con mi reserva para tenerlo a mano.
Criterios de aceptación:
- Dado que reservo en inglés, cuando se crea la reserva, entonces recibo un correo en inglés con código, tour, fecha, hora de salida, punto de encuentro (oficina, presentarse 15 min antes), personas, subtotal, descuento, total, el anticipo que se pedirá al confirmar y cómo pagarlo, resumen de la política de cancelación (48 h), botón de WhatsApp (5633-3618) y datos de contacto.
- Dado que reservo en español, cuando se crea, entonces el correo llega en español.
- Dado que el correo dice claramente "Reserva pendiente: te confirmaremos el lugar en las próximas horas", no "confirmada".
- Dado que marqué "acepto promociones", cuando recibo el comprobante, entonces trae un botón para confirmarlo (R37c, H-CLI-4).
- Dado que el correo rebota o falla, cuando ocurre, entonces el panel lo muestra en esa reserva.
- Dado que el correo sale de reservas@ del dominio de la agencia (D-57; dominio a cargo del equipo técnico, D-74), cuando llega a Gmail u Outlook, entonces no cae en spam (dominio verificado).
- Dado el comprobante (Fase 2), cuando lo leo, entonces trae el enlace "Ver mi reserva" (H-RES-16).
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (SES D-17; contenido D-43, D-50, D-54, D-57; anticipo D-67) · dominio (P-13, D-74) y correo de avisos (A-9 a) pendientes

### H-NOT-3: aviso de confirmación
Como turista quiero saber cuándo mi reserva quedó confirmada.
Criterios de aceptación:
- Dado una reserva pendiente, cuando el personal la pasa a confirmada, entonces recibo un correo "Tu lugar está confirmado" en mi idioma con el monto del anticipo, cómo pagarlo y, si aplica, hasta cuándo (A-2 b).
- Dado que se registra el anticipo, cuando se guarda, entonces recibo un correo con lo pagado y el saldo para el día del tour.
- Dado un tour con anticipo 0 %, cuando se confirma mi reserva, entonces el correo no pide anticipo y dice que todo se paga el día del tour.
- Dado que la agencia contrata el pago con tarjeta (requerimiento aparte, D-73), cuando recibo la confirmación, entonces trae el enlace de pago del anticipo (H-PAG-6).
Fase: 1 · Prioridad: debe (la agencia confirma y luego cobra, D-43) · Estado: [DECIDIDO] (flujo) · plazo [PROPUESTA] (A-2 b)

### H-NOT-4: aviso de cancelación, vencimiento o cambio de fecha
Como turista quiero saber si mi reserva cambió.
Criterios de aceptación:
- Dado que la agencia cancela mi reserva, cuando se guarda, entonces recibo un correo con el motivo (en lenguaje amable) y qué hacer.
- Dado que mi reserva venció (H-RES-4), cuando vence, entonces recibo un correo con enlace para reservar de nuevo.
- Dado que me cambian de fecha, cuando se guarda, entonces recibo un correo con la nueva fecha y el mismo código.
Fase: 1 (cancelación y cambio) / 2 (vencida) · Prioridad: debería · Estado: [PROPUESTA]

### H-NOT-5: recordatorio antes del tour
Como turista quiero un recordatorio el día anterior con hora y punto de encuentro.
Criterios de aceptación:
- Dado una reserva confirmada o pagada para mañana, cuando son las 16:00 en Guatemala, entonces recibo el recordatorio con hora, "preséntate en la oficina 15 minutos antes", qué llevar y saldo pendiente.
- Dado una reserva cancelada o vencida, cuando llega la hora, entonces no se envía.
Fase: 2 (primera mejora de la Fase 2, D-66) · Prioridad: debería · Estado: [DECIDIDO por defecto] (orden, D-66)

### H-NOT-6: resumen diario para la agencia
Como personal quiero recibir cada noche la lista de salidas de mañana.
Criterios de aceptación:
- Dado que mañana hay 3 salidas con reservas, cuando son las 19:00 en Guatemala, entonces recibo un resumen por salida con viajeros, saldo por cobrar y pendientes sin confirmar.
Fase: 2 · Prioridad: podría · Estado: [PROPUESTA]
