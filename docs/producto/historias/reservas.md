# Historias · RES · Reservas

Reglas relacionadas: R1–R11b, R13, R16b, R17, R19, R20–R27 de `reglas-negocio.md`. Datos de cada tour: `tours.md`.

Ronda 2b · 2026-12-21: **4 personas** por reserva en línea, con máximo propio por tour (D-69), **2 pendientes** por
contacto, la pendiente guarda el lugar **3 horas de horario de atención** (reloj detenido de noche, D-68), la agencia
**confirma el cupo y luego cobra el anticipo** (% por tour, 25 % general, D-67), cierre a **hora fija del día anterior**
(D-71), cambios y cancelaciones **hasta 48 h antes**. "(en base)" = ya está en la base nueva; falta API y pantalla.

### H-RES-1: apartar lugar sin pagar
Como visitante quiero elegir fecha, número de personas y dejar mis datos para apartar mi lugar sin pagar en línea.
Criterios de aceptación:
- Dado un tour activo con una salida futura con 5 lugares, cuando reservo 3 personas con datos válidos, entonces recibo un código `GA-` de 6 caracteres, el total = precio × 3 y la salida muestra 2 lugares.
- Dado que lleno el formulario, cuando el correo no tiene formato válido o el teléfono tiene menos de 8 caracteres, entonces no se crea la reserva y veo el error en mi idioma.
- Dado un tour con precio especial en esa fecha, cuando reservo, entonces el total usa el precio especial.
- Dado el Offroad 4x4 a Q2,250, cuando reservo 2 personas, entonces el total es Q4,500.
Fase: 1 · Prioridad: debe · Estado: [ACTUAL] · precios [DECIDIDO] (D-47)

### H-RES-2: último lugar y sin cupo
Como visitante quiero saber si ya no hay lugar para no creer que reservé.
Criterios de aceptación:
- Dado una salida con 1 lugar, cuando dos personas reservan 1 lugar al mismo tiempo, entonces solo una reserva se crea y la otra ve "Solo quedan 0 lugares" en su idioma.
- Dado una salida agotada, cuando veo las fechas, entonces aparece "Agotado" y no la puedo elegir.
- Dado que mi reserva falló por cupo, cuando vuelvo al formulario, entonces la fecha agotada ya no queda seleccionada y la lista de fechas está actualizada.
Fase: 1 · Prioridad: debe · Estado: [ACTUAL] (los dos primeros) / [PROPUESTA] (el tercero)

### H-RES-3: tope de personas y límite anti-abuso
Como agencia quiero que nadie pueda bloquear salidas con reservas falsas y que los grupos grandes me escriban.
Criterios de aceptación:
- Dado el máximo global en 4 (R9) y un tour sin máximo propio, cuando intento elegir 5 personas en el formulario, entonces el selector no sube de 4 y veo "¿Son más de 4? Escríbenos por WhatsApp" con el botón que abre el chat con el nombre del tour.
- Dado que alguien envía 5 personas directo a la API para ese tour, cuando se procesa, entonces se rechaza con el límite (no depende de la pantalla).
- Dado un tour con máximo propio de 6, cuando reservo 6 personas, entonces se acepta; con 7, se rechaza y el sitio ofrece WhatsApp (D-69).
- Dado un tour con máximo propio de 2, cuando intento 3, entonces se rechaza aunque el global sea 4.
- Dado que la agencia cambia el máximo global a 5, cuando intento reservar 5 en un tour sin máximo propio, entonces se acepta sin cambiar el programa y el sitio muestra el nuevo tope.
- Dado que ya tengo 2 reservas pendientes vigentes con el mismo correo o teléfono en la misma salida (R10), cuando intento una tercera, entonces se rechaza con un mensaje para escribir por WhatsApp.
- Dado que una de esas 2 pendientes venció, cuando intento otra, entonces sí se permite.
- Dado una salida de 12 lugares con 7 personas en reservas sin confirmar del sitio (60 %, R10b), cuando intento reservar 1 más, entonces se rechaza e invita a contactar a la agencia.
- Dado que la verificación Turnstile falla o no se envió, cuando envío, entonces no se crea la reserva.
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (mecanismo D-20, D-31; valores D-41, D-69) · 60 % [PROPUESTA] (P-27) · ATV en personas [PROPUESTA] (P-29)

### H-RES-4: vencimiento de pendientes
Como agencia quiero que las reservas que no alcancé a confirmar liberen el cupo solas.
Criterios de aceptación:
- Dado una pendiente creada a las 10:00 y no confirmada, cuando son las 13:00 (3 h dentro del horario de atención, R21), entonces deja de contar en el cupo en ese instante (en base) y en menos de 10 minutos aparece como `vencida` en el panel.
- Dado una salida llena por una pendiente que acaba de vencer, cuando otro turista abre las fechas, entonces ve los lugares disponibles aunque el proceso aún no la haya marcado.
- Dado una vencida, cuando el personal la reactiva y hay cupo, entonces vuelve al estado elegido; si vuelve a `pendiente`, recibe un plazo nuevo de 3 h de atención contado desde la reactivación; si no hay cupo, ve "solo quedan N lugares" (en base).
- Dado que la agencia cambia el plazo (por ejemplo a 4 h), cuando se crea una pendiente nueva, entonces usa el plazo nuevo y las ya creadas conservan el suyo.
- Dado el horario de atención 8:00-20:00 y una reserva hecha a las 23:00, cuando se calcula su vencimiento, entonces vence a las 11:00 del día siguiente (D-68).
- Dado una reserva hecha a las 19:00, cuando se calcula, entonces vence a las 10:00 del día siguiente (1 h antes de las 20:00 + 2 h desde las 8:00).
- Dado una reserva hecha a las 06:00, cuando se calcula, entonces vence a las 11:00 del mismo día.
- Dado una reserva hecha a las 17:30, cuando se calcula, entonces vence a las 08:30 del día siguiente.
- Dado una reserva hecha a las 18:59 para Pacaya ATV del día siguiente a las 7:00, cuando se calcula (daría 09:59), entonces vence a las 07:00, la hora de salida: nunca después (D-68).
- Dado que la agencia cambia el horario de atención a 9:00-18:00, cuando se crea una pendiente nueva, entonces usa el horario nuevo y las ya creadas conservan su vencimiento. [PROPUESTA]
- Dado una pendiente de la noche, cuando el personal la ve en el panel, entonces el tiempo restante que se muestra cuenta solo horas de atención (por ejemplo, a las 23:30 dice "vence mañana 11:00").
- Dado que el proceso automático se detiene, cuando pasan 30 minutos sin correr, entonces se avisa al equipo técnico (el cupo sigue correcto).
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (en base, D-23; 3 h, D-42; reloj de noche D-68) · horario real por confirmar (P-33) · aviso al turista Fase 2 (H-NOT-4)

### H-RES-5: cierre de la reserva en línea en hora de Guatemala
Como agencia quiero que no se puedan reservar salidas que ya partieron o que cierran antes, según cada tour.
Criterios de aceptación:
- Dado Acatenango (salida 8:00, cierre 7 pm del día anterior), cuando en Guatemala son las 19:01 del día anterior, entonces esa salida ya no se ofrece ni se acepta; a las 18:59 sí.
- Dado el Offroad 4x4 (salida 7:00, cierre 3 pm del día anterior), cuando son las 15:01 del día anterior, entonces no se acepta.
- Dado Atitlán (salida 5:30, cierre a las 19:00 del día anterior, D-71), cuando son las 18:59 del día anterior, entonces se acepta; a las 19:01, no (ya no se usa la aproximación de 11 h).
- Dado Pacaya ATV (salida 7:00) y Pueblos en ATV (salidas 10:00 y 14:00), cuando son las 19:01 del día anterior, entonces ninguna de esas salidas se acepta; a las 18:59, todas sí (D-70).
- Dado un tour con hora fija de cierre y también horas de corte cargadas, cuando se calcula, entonces manda la hora fija. [PROPUESTA] (P-A20)
- Dado Rapel o Semuc, que no tienen cierre propio, cuando se calcula, entonces usan el valor por defecto de 12 h (Rapel cierra a las 19:00, Semuc a las 20:00 del día anterior).
- Dado que son las 18:30 en Guatemala (00:30 UTC del día siguiente), cuando veo las fechas, entonces "hoy" sigue siendo el día de Guatemala.
- Dado que la pantalla tenía la salida abierta antes del cierre, cuando envío después, entonces la API rechaza con "la salida ya no está disponible" en mi idioma.
- Dado que el personal registra desde el panel una reserva después del cierre, cuando la guarda, entonces se permite (no así en una salida cerrada).
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (en base, D-25, D-26; valores D-45, D-46; hora fija D-70, D-71) · precedencia [PROPUESTA] (P-A20)

### H-RES-6: no duplicar por red caída o doble clic
Como visitante quiero reintentar si se cayó la red sin terminar con dos reservas.
Criterios de aceptación:
- Dado que envío y la red se cae antes de la respuesta, cuando vuelvo a enviar el mismo formulario, entonces existe una sola reserva y veo su código.
- Dado que hago doble clic en "Apartar mi lugar", cuando se procesa, entonces se crea una sola reserva.
- Dado que la red falla, cuando veo el error, entonces el mensaje está en mi idioma y tiene botón "Reintentar" (no un error técnico).
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (en base, D-27) · mensajes [PROPUESTA]

### H-RES-7: confirmación que no se pierde
Como visitante quiero volver a ver mi código aunque recargue la página y saber qué sigue.
Criterios de aceptación:
- Dado que acabo de reservar, cuando recargo la página, entonces sigo viendo la confirmación con el código, tour, fecha, hora, personas y total.
- Dado que cierro el navegador, cuando busco mi código, entonces lo tengo en el correo de comprobante (H-NOT-2).
- Dado la confirmación, cuando la veo, entonces dice que la reserva está **pendiente**, que la agencia confirmará el cupo en horario de atención y que después pedirá un anticipo del X % (Q monto) con el % del tour (25 % si el tour no tiene otro, D-67), con las formas de pago y un resumen de la política de cancelación.
- Dado un tour con anticipo 0 %, cuando veo la confirmación, entonces no se menciona anticipo y dice que todo se paga el día del tour.
- Dado la confirmación, cuando la veo, entonces no dice "no se te cobra nada" (texto actual) sino el anticipo que se pedirá.
Fase: 1 · Prioridad: debe · Estado: [PROPUESTA] · flujo y % por tour [DECIDIDO] (D-43, D-67) · 25 % por confirmar (P-32)

### H-RES-8: aceptar políticas al reservar
Como agencia quiero que el turista acepte las condiciones antes de reservar.
Criterios de aceptación:
- Dado el formulario, cuando no marco "Acepto la política de cancelación y el aviso de privacidad", entonces no puedo enviar.
- Dado que acepto, cuando se crea la reserva, entonces queda guardada la versión de la política aceptada y la fecha (R28).
- Dado que la agencia publica una política nueva, cuando veo una reserva vieja, entonces sigue mostrando la versión que se aceptó.
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (mecanismo, D-36; política D-54) · montos de reembolso (A-4)

### H-RES-9: conductor y acompañante en ATV
Como visitante que reserva un ATV quiero indicar cuántas cuatrimotos y cuántos acompañantes para pagar lo correcto.
Criterios de aceptación:
- Dado Pueblos en ATV, cuando elijo 2 conductores y 1 acompañante, entonces el total = 2 × Q600 + 1 × Q300 = Q1,500 y así lo calcula el servidor (R14).
- Dado un tour ATV, cuando elijo 0 conductores, entonces no puedo reservar.
- Dado un tour ATV, cuando elijo más acompañantes que conductores, entonces no puedo reservar (máximo uno por cuatrimoto).
- Dado una salida ATV con 3 cuatrimotos libres, cuando reservo 2 conductores y 2 acompañantes, entonces el cupo baja 2 (se cuenta en cuatrimotos, R11b) y quedan 1.
- Dado una salida ATV con 1 cuatrimoto libre, cuando reservo 2 conductores, entonces se rechaza con "solo queda 1 cuatrimoto".
- Dado Pacaya ATV sin precio de acompañante cargado (A-7 a, aplazada), cuando lo veo, entonces no se ofrece la opción de acompañante y el sitio invita a escribir por WhatsApp para ir en pareja.
- Dado Pueblos en ATV, cuando reservo 1 conductor y 0 acompañantes, entonces se acepta (el acompañante es opcional, D-72) y no se pide edad.
- Dado un tour que no es ATV, cuando reservo, entonces no veo la opción de acompañante.
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO por defecto] (D-48; mecanismo D-34; opcional D-72) · Pacaya y edad aplazadas (A-7 a, c) · tope en personas [PROPUESTA] (P-29)

### H-RES-10: cambiar fecha o personas de una reserva
Como personal de la agencia quiero mover una reserva a otra fecha o cambiar personas cuando el turista lo pide.
Criterios de aceptación:
- Dado una reserva confirmada de 2 personas el día 10, cuando la muevo al día 12 que tiene 3 lugares, entonces queda en el día 12, el código no cambia, el día 10 libera 2 lugares y el turista recibe un aviso.
- Dado que el día 12 tiene 1 lugar, cuando intento mover 2 personas, entonces la base lo rechaza (en base) y nada cambia.
- Dado que la nueva fecha tiene otro precio, cuando la muevo, entonces **se mantiene el precio original** (R19, D-55).
- Dado una reserva con 10 % de una promo que ya venció, cuando la muevo de fecha, entonces conserva el 10 % (R16b, D-60).
- Dado que faltan menos de 48 h para el tour, cuando muevo la reserva, entonces el panel avisa "cambio tardío: aplica recargo" y el personal decide si lo registra (monto: A-5).
- Dado que la reserva ya tuvo un cambio de fecha gratis, cuando pido otro, entonces el panel avisa que ya usó su cambio gratis. [PROPUESTA] (A-5 b)
- Dado que cambio de 2 a 4 personas, cuando hay cupo, entonces el total se recalcula con el mismo precio por persona y el mismo descuento.
- Dado una reserva cancelada o de una fecha pasada, cuando intento moverla, entonces no se permite.
- Dado cualquier cambio, cuando se guarda, entonces queda en el historial (H-RES-13).
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (precio y 48 h, D-55) · recargo y cambios gratis [PROPUESTA] (A-5)

### H-RES-11: cancelar con confirmación y motivo
Como personal quiero cancelar una reserva sin errores de dedo y dejando constancia del motivo.
Criterios de aceptación:
- Dado una reserva, cuando elijo cancelar, entonces se pide confirmación y un motivo de la lista (cliente lo pidió · no pagó · clima o volcán · la agencia canceló · reserva duplicada · reserva falsa · otro); con "otro" se pide una nota; sin motivo no se cancela.
- Dado que alguien cancela por la API sin motivo o con un motivo fuera de la lista, cuando se procesa, entonces se rechaza (D-78).
- Dado una reserva cancelada, cuando abro su detalle, entonces veo el motivo y, si es "otro", la nota.
- Dado que cancelo, cuando se guarda, entonces el cupo se libera y el turista recibe aviso (H-NOT-4).
- Dado una reserva con anticipo pagado y motivo "clima o volcán" o "la agencia canceló", cuando la cancelo antes del tour, entonces el panel indica reembolsar el 100 % de lo pagado (R27).
- Dado una reserva con anticipo pagado que el cliente cancela con 48 h o más, cuando la cancelo, entonces el panel indica el monto según la política (A-4); con menos de 48 h, indica que no corresponde reembolso salvo que la agencia decida otra cosa. [PROPUESTA] (A-4)
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (motivos D-56, en construcción D-78; política D-54) · montos [PROPUESTA] (A-4, abierta)

### H-RES-12: reactivar solo con cupo
Como agencia quiero no sobrevender al reactivar una reserva.
Criterios de aceptación:
- Dado una reserva cancelada de 3 personas y una salida con 2 lugares, cuando intento reactivarla, entonces se rechaza con "solo quedan 2 lugares".
- Dado que hay 3 o más lugares, cuando la reactivo, entonces vuelve al estado elegido y el cupo baja.
- Dado una reserva confirmada en una salida que ya está sobrevendida, cuando la marco pagada, entonces se permite (no sube la ocupación).
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (en base, D-24) · pantalla [PROPUESTA]

### H-RES-13: historial de la reserva
Como dueño quiero saber quién cambió qué en una reserva.
Criterios de aceptación:
- Dado una reserva, cuando cambia estado, fecha, personas, monto, descuento (incluida una cortesía) o se registra un pago, entonces se guarda quién, cuándo, valor anterior y nuevo.
- Dado el detalle de una reserva en el panel, cuando lo abro, entonces veo el historial en orden cronológico.
- Dado que nadie puede editar ni borrar el historial desde el panel.
Fase: 1 · Prioridad: debería · Estado: [PROPUESTA]

### H-RES-14: cancelación masiva
Como agencia quiero cancelar varias reservas a la vez (por clima o por abuso).
Criterios de aceptación:
- Dado que selecciono 15 reservas, cuando elijo "Cancelar seleccionadas" con motivo, entonces las 15 quedan canceladas tras una sola confirmación que dice "15 reservas".
- Dado que cancelo por "clima o volcán", cuando se cancelan, entonces cada turista recibe el aviso con el reembolso del 100 % (y la opción de cambio de fecha si A-4 d lo confirma).
Fase: 1 · Prioridad: debería · Estado: [PROPUESTA]

### H-RES-15: crear reserva desde el panel
Como personal quiero registrar una reserva que llegó por WhatsApp, Instagram o en la oficina para que el cupo sea real.
Criterios de aceptación:
- Dado el panel, cuando creo una reserva con los datos del cliente, entonces aplica las mismas reglas de cupo y precio que la pública, sin Turnstile ni tope de 4 personas (máximo 30), puede saltarse el cierre, y queda marcado su origen (web, WhatsApp, oficina, Instagram).
- Dado un grupo de 12 que escribió por WhatsApp, cuando lo registro, entonces se permite si hay cupo.
Fase: 1 · Prioridad: debería · Estado: [PROPUESTA] · sube a "debe" porque la agencia vende por Instagram y WhatsApp (D-44) y los grupos de más de 4 pasan por ahí (D-69)

### H-RES-16: "Mi reserva" sin cuenta (enlace por correo)
Como turista con reserva quiero abrir mi reserva desde un enlace que me llega al correo, y pedir un cambio o cancelarla.
Criterios de aceptación:
- Dado mi correo de comprobante, cuando abro el enlace "Ver mi reserva", entonces veo tour, fecha, hora, personas, total, pagado, saldo y estado, sin crear cuenta.
- Dado la página "Mi reserva", cuando escribo mi correo (y mi código), entonces veo siempre el mismo mensaje "si existe una reserva, te enviamos un enlace", exista o no.
- Dado un enlace ya usado o con más de 24 h, cuando lo abro, entonces veo "este enlace venció" y puedo pedir otro.
- Dado muchas solicitudes desde el mismo lugar en poco tiempo, cuando pido otro enlace, entonces se bloquea temporalmente.
- Dado que faltan 48 h o más, cuando pido cancelar, entonces se cancela y veo lo que corresponde reembolsar (A-4); si faltan menos de 48 h, no puedo cancelar ni cambiar desde el enlace y veo cómo contactar a la agencia.
- Dado que pido cambio de fecha con 48 h o más, cuando lo envío, entonces la agencia recibe la solicitud y la reserva no cambia hasta que el personal la aprueba.
Fase: 2 · Prioridad: debería · Estado: [DECIDIDO] (acceso por enlace, D-35; 48 h, D-54) · montos [PROPUESTA] (A-4)

### H-RES-17: cliente sin cuenta que luego se registra
Como cliente registrado quiero ver las reservas que hice antes de tener cuenta.
Criterios de aceptación:
- Dado que reservé 2 veces sin cuenta con ana@x.com, cuando creo una cuenta con ana@x.com y verifico el correo, entonces veo esas 2 reservas.
- Dado que creo la cuenta con otro correo, cuando entro, entonces no veo esas reservas.
- Dado que no verifiqué el correo, cuando entro, entonces no veo reservas previas.
Fase: 3 · Prioridad: podría · Estado: [PROPUESTA]

### H-RES-18: confirmar el cupo y pedir el anticipo
Como personal quiero confirmar que hay lugar y luego pedir el anticipo, como trabajamos hoy.
Criterios de aceptación:
- Dado una reserva pendiente de 2 personas en Acatenango (total Q1,300) creada con el anticipo general del 25 %, cuando el personal la confirma, entonces pasa a `confirmada`, deja de vencer y el panel muestra el anticipo a cobrar Q325 y el saldo Q975.
- Dado que después de crear esa reserva el % de Acatenango se cambia a 30 %, cuando el personal la confirma, entonces sigue mostrando Q325 (la reserva guardó su copia, D-67); una reserva nueva usa 30 %.
- Dado un tour con anticipo 0 %, cuando confirmo una reserva, entonces no se pide anticipo y el correo de confirmación dice que todo se paga el día del tour.
- Dado una reserva creada desde el panel, cuando se guarda, entonces también guarda el % y el monto del anticipo del tour. [PROPUESTA] (P-A21)
- Dado que confirmo, cuando se guarda, entonces el turista recibe el correo de confirmación con el monto del anticipo y cómo pagarlo (H-NOT-3).
- Dado una reserva `confirmada` sin ningún pago, cuando pasa el plazo que defina la agencia (A-2 b), entonces el panel la marca "anticipo vencido" para que el personal la cancele o le dé más tiempo. [PROPUESTA] (P-A13)
- Dado una pendiente ya vencida, cuando intento confirmarla, entonces solo se permite si hay cupo (R7).
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (flujo, D-43; % por tour y copia, D-67) · plazo [PROPUESTA] (A-2 b) · cálculo [PROPUESTA] (P-34)

### H-RES-19: elegir horario cuando el tour sale dos veces al día
Como visitante quiero elegir entre la salida de las 10:00 y la de las 14:00 del Tour de Pueblos en ATV.
Criterios de aceptación:
- Dado Pueblos en ATV el día 10, cuando elijo la fecha, entonces veo dos horarios (10:00 y 14:00), cada uno con sus cuatrimotos disponibles.
- Dado que la salida de las 10:00 está llena, cuando la veo, entonces aparece "Agotado" y puedo elegir la de las 14:00.
- Dado que reservo la de las 14:00, cuando se crea, entonces la reserva, el comprobante y el panel muestran "14:00" y solo baja el cupo de esa salida.
- Dado el cierre a las 19:00 del día anterior (D-70), cuando son las 19:01 del día 9, entonces ninguno de los dos horarios del día 10 se acepta en línea.
- Dado que el personal genera salidas de Pueblos en ATV para una semana, cuando las crea, entonces hay dos por día (10:00 y 14:00) y no se puede crear otra salida a la misma hora el mismo día.
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (D-49; hora por salida D-76, en construcción)

### H-RES-20: casilla "necesito factura"
Como visitante quiero avisar que necesito factura para que la agencia me la prepare.
Criterios de aceptación:
- Dado el formulario, cuando marco "Necesito factura", entonces la reserva lo guarda y el aviso al operador y el panel lo muestran.
- Dado que no la marco, cuando reservo, entonces la reserva se crea igual (es opcional) y no se piden NIT ni pasaporte.
Fase: 1 · Prioridad: debe (ya en construcción, D-77) · Estado: [DECIDIDO por defecto] (D-53)
