# Historias · PAG · Pagos y anticipos

Reglas relacionadas: R27–R34c.

Ronda 2b · 2026-12-21: hay anticipo, con % **definido por tour** (25 % si el tour no tiene el suyo; la reserva guarda su
copia, D-67), que se cobra **después** de que la agencia confirma el cupo (D-43); se aceptan efectivo Q y USD,
transferencia, depósito, tarjeta en oficina y enlace de pago (D-51). El pago con tarjeta **en el sitio** es Fase 2 y
requerimiento adicional fuera del alcance contratado (D-73).

### H-PAG-1: ver cómo pagar antes de reservar
Como visitante quiero saber cómo y cuándo pago antes de apartar mi lugar.
Criterios de aceptación:
- Dado el formulario de reserva de Acatenango (anticipo 25 %) con 2 personas, cuando lo veo, entonces dice que no pago nada al reservar, que la agencia confirmará el cupo y después pedirá un anticipo del 25 % (Q325), y que el saldo (Q975) se paga el día del tour antes de salir, en mi idioma.
- Dado que cambio el número de personas en el formulario, cuando lo cambio, entonces el monto del anticipo se actualiza.
- Dado un tour con anticipo 0 %, cuando veo el formulario, entonces no menciona anticipo y dice que todo se paga el día del tour.
- Dado el formulario, cuando lo veo, entonces lista las formas de pago: efectivo en quetzales o dólares, transferencia, depósito, tarjeta en la oficina y enlace de pago.
- Dado la confirmación y el comprobante, cuando los veo, entonces muestran el monto del anticipo, el saldo y cómo pagar (datos bancarios si la agencia los da, A-9 e).
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (D-43, D-51, D-67) · 25 % por confirmar (P-32)

### H-PAG-2: registrar un pago manual
Como personal quiero registrar cada pago que recibo (anticipo o saldo) para saber cuánto debe cada reserva.
Criterios de aceptación:
- Dado una reserva confirmada de Q1,300 con anticipo guardado del 25 % (Q325), cuando registro Q325 por transferencia, entonces la reserva muestra pagado Q325, saldo Q975 y estado de pago "anticipo".
- Dado que registro el saldo de Q975 en efectivo el día del tour, cuando lo guardo, entonces el saldo es Q0 y la reserva pasa a `pagada`.
- Dado que registro un pago menor al anticipo, cuando lo guardo, entonces se acepta y el panel muestra "anticipo incompleto".
- Dado que registro un monto mayor al saldo, cuando guardo, entonces se pide confirmación explícita.
- Dado que registro un monto 0 o negativo, cuando guardo, entonces se rechaza.
- Dado el método, cuando registro, entonces elijo entre efectivo Q, efectivo USD, transferencia, depósito, tarjeta en oficina o enlace de pago.
- Dado un pago registrado, cuando lo veo, entonces muestra monto, moneda, método, fecha, referencia opcional y quién lo registró.
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (métodos D-51; modelo D-33) · pantalla [PROPUESTA]

### H-PAG-3: pago en dólares
Como personal quiero registrar pagos en USD para turistas que pagan en dólares.
Criterios de aceptación:
- Dado que registro USD 50 con el tipo de cambio del día que fija la agencia (por ejemplo 7.70), cuando guardo, entonces se acredita Q385 al saldo y se guardan ambos montos y el tipo de cambio.
- Dado el Offroad 4x4, si la agencia confirma que USD 300 es un precio fijo (A-6 a), cuando registro USD 300 por persona, entonces cubre el total sin importar el tipo de cambio. [PROPUESTA] (P-A18)
Fase: 1 · Prioridad: debe (la agencia acepta dólares, D-51) · Estado: [DECIDIDO por defecto] (tipo de cambio del día) · precio fijo USD [PROPUESTA]

### H-PAG-4: registrar un reembolso
Como administrador quiero registrar reembolsos para que el cobrado sea real.
Criterios de aceptación:
- Dado una reserva cancelada por clima con Q390 pagados, cuando registro un reembolso de Q390 (100 %, R27), entonces pagado neto = Q0 y el dashboard descuenta ese monto de "cobrado".
- Dado que intento reembolsar más de lo pagado, cuando guardo, entonces se rechaza.
- Dado que soy personal (no dueño), cuando intento registrar un reembolso, entonces no se permite (R46).
Fase: 1 · Prioridad: debería · Estado: [DECIDIDO] (100 % si cancela la agencia, D-54) · otros montos [PROPUESTA] (A-4)

### H-PAG-5: corregir un pago mal registrado
Como administrador quiero anular un pago registrado por error sin borrar la evidencia.
Criterios de aceptación:
- Dado un pago registrado por error, cuando lo anulo con motivo, entonces se agrega un registro de anulación: el pago deja de sumar al saldo pero sigue visible como anulado.
- Dado cualquier pago, cuando alguien intenta editarlo o borrarlo, entonces no se permite (ni desde el panel ni desde la API).
Fase: 1 · Prioridad: debería · Estado: [DECIDIDO] (pagos que solo se agregan, D-33)

### H-PAG-6: pagar el anticipo con tarjeta en el sitio
Como visitante quiero pagar el anticipo con tarjeta cuando la agencia confirma mi lugar, sin ir a la oficina ni hacer transferencias.
Criterios de aceptación:
- Dado que la agencia confirmó mi reserva, cuando abro el enlace de pago del correo de confirmación, entonces veo el monto del anticipo y pago con tarjeta en una página segura del proveedor.
- Dado que pago con éxito, cuando vuelvo, entonces la reserva tiene el anticipo registrado automáticamente y recibo el comprobante del pago.
- Dado que el pago es rechazado, cuando vuelvo, entonces la reserva sigue `confirmada` sin pago y puedo reintentar o pagar por otro medio.
- Dado que cierro la ventana durante el pago, cuando el proveedor confirma después, entonces el pago igual se registra (no depende de mi navegador).
- Dado que el proveedor confirma el mismo pago dos veces, cuando llega el segundo aviso, entonces no se registra doble.
- Dado que la reserva ya se canceló o se liberó, cuando llega un pago tardío, entonces se avisa al personal para reembolsar o reubicar.
- Dado una reserva pendiente (sin confirmar), cuando busco pagar, entonces no hay enlace: primero confirma la agencia (D-43).
Fase: 2 · **requerimiento adicional fuera del alcance contratado, cotización aparte (D-73)** · Prioridad: debe si se contrata · Estado: [DECIDIDO] (fase y alcance, D-73) · proveedor y comisión: solo si se contrata (A-8 b, c; P-A17)

### H-PAG-7: enlace de pago desde el panel
Como personal quiero mandar por correo o WhatsApp un enlace de pago con el monto exacto (anticipo o saldo).
Criterios de aceptación:
- Dado una reserva confirmada con anticipo pendiente de Q325, cuando genero el enlace, entonces cobra Q325 y al pagarse se registra solo en la reserva.
- Dado una reserva con saldo Q975, cuando genero el enlace del saldo, entonces cobra Q975.
- Dado que la agencia decide cobrar un recargo por tarjeta (A-8 c), cuando genero el enlace, entonces el monto lo incluye y se ve por separado.
Fase: 2 (junto con H-PAG-6, mismo requerimiento adicional, D-73) · Prioridad: debería si se contrata · Estado: [PROPUESTA]
