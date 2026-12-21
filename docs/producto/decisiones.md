# Decisiones

Registro de decisiones de producto. Formato: `D-n · fecha · quién decidió · decisión · fuente`.

- Ronda 1 (2026-11-23): hechos que ya estaban en el código o que el dueño del proyecto dijo en el encargo.
- Ronda 1b (2026-11-24): decisiones de arquitectura del dueño del proyecto y reglas ya implementadas en la base nueva
  (`db/migrations/`, ver `db/README.md`).
- Ronda 2 (2026-12-18): respuestas de la agencia al cuestionario (`respuestas/cuestionario-respondido-2026-12-18.pdf`).
  Las respuestas en blanco se registran como **"por defecto"**: se usa la propuesta del cuestionario, pero la agencia no
  la confirmó con sus palabras. Lo ambiguo **no** se decidió: quedó en `aclaraciones-ronda-2.md` (A-1 a A-9).
- Ronda 2b (2026-12-21): respuestas del dueño del proyecto (en nombre de la agencia) a las aclaraciones A-1 a A-9, con la
  interpretación del líder técnico, y decisiones técnicas del líder técnico que ya se están construyendo (D-67 a D-80).

Cuando una decisión reemplaza a otra, la anterior se marca como *reemplazada* y no se borra.

## Ronda 1 · 2026-11-23

| # | Fecha | Quién | Decisión | Fuente |
|---|---|---|---|---|
| D-1 | 2026-11-23 | Dueño del proyecto | El proyecto se vendió a la agencia y sale a producción. | Encargo ronda 1 |
| D-2 | 2026-11-23 | Dueño del proyecto | No hay pagos en línea: la reserva queda pendiente y el operador confirma por WhatsApp. **Se mantiene para la Fase 1 (D-73):** el pago con tarjeta en el sitio es Fase 2 y requerimiento aparte. | Encargo ronda 1; `TourPage.tsx`, `i18n.tsx` |
| D-3 | 2026-11-23 | Dueño del proyecto | Solo existe inicio de sesión para el personal de la agencia; no hay cuentas de clientes. | Encargo ronda 1; `AdminApp.tsx` |
| D-4 | 2026-11-23 | Dueño del proyecto | El producto llevará varios módulos: inicio de sesión, reservas, dashboard y otros por definir. | Encargo ronda 1 |
| D-5 | 2026-11-23 | Dueño del proyecto (técnica) | ~~El backend es Supabase (Postgres, RLS, funciones SQL, Edge Functions).~~ **Reemplazada por D-13 y D-14.** | Encargo ronda 1 |
| D-6 | existente | Código | El sitio público es bilingüe, inglés por defecto, con selector EN/ES; si falta el texto en inglés se muestra el español. | `i18n.tsx`, README |
| D-7 | existente | Código | Precios por persona en quetzales; una salida puede tener precio especial. El total lo calcula el servidor. | `schema.sql`, `admin.sql` |
| D-8 | existente | Código | Cupo por salida validado en el servidor; las canceladas no ocupan cupo. | `ga_crear_reservacion` |
| D-9 | existente | Código | Estados de reserva: pendiente, confirmada, pagada, cancelada (se agrega `vencida`, ver D-23). Toda reserva nueva entra como pendiente. | `schema.sql` |
| D-10 | existente | Código | Una promoción por reserva, por porcentaje, con vigencia y para un tour o todos (ver D-26). | `admin.sql` |
| D-11 | existente | Código | El consentimiento de marketing es opcional y viene desmarcado. | `TourPage.tsx` |
| D-12 | existente | Código | Todos los tours salen desde Antigua Guatemala; contacto principal por WhatsApp e Instagram. | `seed.sql`, `supabase.ts` |

## Ronda 1b · 2026-11-24 · Plataforma (decisiones del dueño del proyecto)

| # | Fecha | Quién | Decisión | Fuente |
|---|---|---|---|---|
| D-13 | 2026-11-24 | Dueño del proyecto | Backend propio: una API en NestJS entre el sitio y la base PostgreSQL. El sitio y el panel ya no hablan directo con la base. | Encargo ronda 1b; `docs/arquitectura/backend-propio-aws.md` (rama `docs/arquitectura-objetivo`) |
| D-14 | 2026-11-24 | Dueño del proyecto | Supabase queda solo como base de pruebas (desarrollo). No se usa en producción. | Encargo ronda 1b |
| D-15 | 2026-11-24 | Dueño del proyecto | Producción en AWS Lightsail: servidor de 1 GB + base PostgreSQL administrada con respaldos diarios automáticos, en una sola región y una sola zona. Se acepta que una falla pueda dejar el sitio caído 30-60 minutos. | Encargo ronda 1b; `docs/arquitectura/costos-mensuales.md` |
| D-16 | 2026-11-24 | Dueño del proyecto | Inicio de sesión del panel con Amazon Cognito. Cognito solo identifica a la persona; su rol (dueño, admin, personal, guía) y si está activa se guardan en la base. | Encargo ronda 1b; `db/migrations/20261123120000_linea_base.sql` (`usuarios_panel`) |
| D-17 | 2026-11-24 | Dueño del proyecto | Correos (avisos y comprobantes) con Amazon SES; imágenes en S3. | Encargo ronda 1b |
| D-18 | 2026-11-24 | Dueño del proyecto | **No se lanza la versión actual.** La salida a producción espera al backend nuevo. | Encargo ronda 1b |
| D-19 | 2026-11-24 | Dueño del proyecto | Costo estimado de producción ≈ 25 USD/mes (≈ 30 USD/mes con colchón del 20 %). Precios de lista, a confirmar con la calculadora de AWS. | `docs/arquitectura/costos-mensuales.md` |
| D-20 | 2026-11-24 | Dueño del proyecto | Verificación anti-robots del formulario con Cloudflare Turnstile (invisible para el turista). | Propuesta de arquitectura, respuesta a P-A1 |
| D-21 | 2026-11-24 | Dueño del proyecto | El sitio vive en S3 + CloudFront con dominio propio (se deja GitHub Pages). Los enlaces directos a `/tour/...` y a las políticas abren bien y muestran vista previa en WhatsApp. | P-A8 |
| D-22 | 2026-11-24 | Dueño del proyecto | El panel trabaja con páginas de resultados y métricas calculadas en el servidor; no hay límite de 1000 filas. | P-A9 |

## Ronda 1b · 2026-11-24 · Reglas ya implementadas en la base nueva

Implementado en `db/migrations/20261124120000_correcciones_negocio.sql`, con pruebas. Falta que la API y las pantallas
lo usen. Los **valores** de D-28 son propuestas hasta que la agencia los confirme.

| # | Fecha | Quién | Decisión | Fuente |
|---|---|---|---|---|
| D-23 | 2026-11-24 | Dueño del proyecto | Nuevo estado `vencida`. Una pendiente tiene fecha de vencimiento; al vencer deja de ocupar cupo **en ese instante** (aunque el proceso que la marca como `vencida` pase cada pocos minutos). | Migración; P-A2 |
| D-24 | 2026-11-24 | Dueño del proyecto | Cupo protegido en la base: nadie (ni el panel) puede pasarse del cupo al crear, reactivar, cambiar de fecha o subir personas; el cupo de una salida no puede bajar por debajo de lo ya reservado. Confirmar o marcar pagada una reserva que ya ocupaba lugar no se bloquea. | Migración |
| D-25 | 2026-11-24 | Dueño del proyecto | Todas las fechas del negocio ("hoy", vencimientos, cortes) se calculan en hora de Guatemala. | Migración |
| D-26 | 2026-11-24 | Dueño del proyecto | Cada tour puede tener su **hora de salida** y sus **horas de corte** (cuántas horas antes de salir se cierra la reserva en línea). Si el tour no las define, se usa el valor por defecto. El panel puede registrar una reserva fuera de plazo; el sitio público no. | Migración |
| D-27 | 2026-11-24 | Dueño del proyecto | Protección contra reservas duplicadas: si el turista reenvía por doble clic o red caída, se crea una sola reserva. | Migración (`client_ref`) |
| D-28 | 2026-11-24 | Dueño del proyecto | *(Valores actualizados en rondas 2 y 2b: ver D-41, D-42, D-62, D-67 a D-71; el 60 % sigue como propuesta, P-27.)* Los valores de negocio son **parametrizables** (se cambian sin programar y cada cambio queda registrado). Valores iniciales, **pendientes de confirmar por la agencia**: vencimiento de pendientes 24 h; máximo 10 personas por reserva en línea; máximo 2 pendientes por correo/teléfono en la misma salida; % máximo del cupo retenido por pendientes 60 % (D-39); corte por defecto 12 h antes de la salida. | Migración (`ga.configuracion`); `db/README.md` |
| D-29 | 2026-11-24 | Dueño del proyecto | Promociones con alcance explícito: valen para **un tour** o para **todos los tours** (marcado a propósito). Al borrar un tour, sus promociones se desactivan. Las promociones sin tour que existían quedaron desactivadas y se reactivan a mano si de verdad eran para todos. | Migración; `db/README.md` |
| D-30 | 2026-11-24 | Dueño del proyecto | ~~El consentimiento de marketing vale la decisión más reciente del cliente.~~ **Reemplazada en parte por D-38.** Se mantiene: el consentimiento se guarda como historial (reserva, baja, panel). | Migración (`ga.consentimientos`, vista `clientes`) |
| D-38 | 2026-11-24 | Dueño del proyecto | *(Confirmada por la agencia por defecto, D-63.)* Vale la decisión más reciente del cliente, **salvo una baja**: una baja solo la revierte un consentimiento posterior registrado por el personal desde el panel. Marcar la casilla en una reserva nueva no vuelve a suscribir a quien se dio de baja. Implementado; la agencia solo lo confirma (P-28). | Migración (vista `ga.clientes`); `db/README.md` |
| D-39 | 2026-11-24 | Dueño del proyecto | Las reservas sin confirmar hechas en el sitio no pueden retener más de un % del cupo de cada salida (valor configurable, inicial **60 %**, rango 10-100, pendiente de confirmar por la agencia). Si se supera, el sitio rechaza la reserva e invita a contactar a la agencia. Implementado en la base y la API. | Migración (`pct_max_cupo_pendiente_web`); API (`GA_CUPO_RETENIDO`) |

## Ronda 1b · 2026-11-24 · Respuestas del arquitecto aceptadas (P-A1..A9)

| # | Fecha | Quién | Decisión | Fuente |
|---|---|---|---|---|
| D-31 | 2026-11-24 | Dueño del proyecto | Límites del formulario (tope de personas, pendientes por contacto, anti-robots) se aplican en la API dentro de la misma operación que crea la reserva; ya nadie puede saltárselos llamando directo a la base. | P-A1 |
| D-32 | 2026-11-24 | Dueño del proyecto | Avisos y correos: se guardan en una cola en la misma operación que la reserva y se envían por SES con reintentos y alarma si fallan. **WhatsApp sigue siendo manual en la Fase 1.** | P-A3 |
| D-33 | 2026-11-24 | Dueño del proyecto | Pagos como registros que solo se agregan (una corrección es un registro nuevo), con moneda y tipo de cambio; el saldo se calcula. | P-A4 |
| D-34 | 2026-11-24 | Dueño del proyecto | Acompañante y extras: cada tour tiene tarifas (por ejemplo conductor y acompañante) y la reserva guarda líneas por tarifa. Cada tour define si su cupo se cuenta en personas o en vehículos. | P-A5 |
| D-35 | 2026-11-24 | Dueño del proyecto | "Mi reserva" sin cuenta: el turista pide acceso y recibe **un enlace por correo** de un solo uso que vence en 24 h. La pantalla responde igual exista o no la reserva y limita intentos. No usa Cognito. | P-A6 |
| D-36 | 2026-11-24 | Dueño del proyecto | Políticas con versiones que no se modifican; cada reserva guarda qué versión aceptó el turista. | P-A7 |
| D-37 | 2026-11-24 | Dueño del proyecto | Panel sin registro público y con segundo factor obligatorio (app autenticadora) para todo el personal. Las cuentas de clientes, si llegan (Fase 3), van separadas. | Diseño de arquitectura aceptado (sección 5) |

## Ronda 2 · 2026-12-18 · Respuestas de la agencia al cuestionario

Quién: **agencia** (cuestionario respondido el 2026-12-18). "Expresa" = la agencia lo escribió; "por defecto" = dejó la
casilla en blanco y vale la propuesta del cuestionario. La pregunta del cuestionario va entre paréntesis con su P-n.

**Nota de lectura:** el PDF y el texto extraído coinciden, y cada respuesta está en la casilla de su pregunta (también
"unas 3 horas", bajo la 1.3). Solo dos respuestas se cruzan con otra pregunta y quedaron por aclarar: 1.3b con 1.1
(4 o 5 personas, A-3) y 1.4 con 3.1 (anticipo de 25 % o 30 %, A-1). Ninguna respuesta sobre cancelaciones aparece
bajo la 3.3 (factura): ahí dice "no tenemos preferencia". En la tabla B, la columna "Cupo hoy en el sitio" de
Acatenango dice 25 (el cuestionario decía 20); no afecta, porque el cupo correcto que dieron es 40.

| # | Fecha | Quién | Decisión | Tipo | Pregunta |
|---|---|---|---|---|---|
| D-40 | 2026-12-18 | Agencia | ~~Máximo **5 personas**~~ **Reemplazada por D-69 (4 personas).** Máximo 5 personas por reserva en línea; si son más, el sitio ofrece contacto directo con la agencia (WhatsApp). Pendiente de confirmar si el número es 4 o 5 (A-3, por la respuesta de la 1.3b). | Expresa | 1.1 (P-4) |
| D-41 | 2026-12-18 | Agencia | Máximo **2 reservas sin confirmar a la vez** por correo o teléfono para el mismo tour y fecha. | Por defecto | 1.2 (P-4) |
| D-42 | 2026-12-18 | Agencia | Una reserva sin confirmar guarda el lugar **3 horas** desde que se hizo; luego se libera sola. Qué pasa de noche: A-2. | Expresa | 1.3 (P-5) |
| D-43 | 2026-12-18 | Agencia | Flujo de confirmación: **la agencia confirma primero que hay cupo y después cobra el anticipo**. El anticipo no se cobra al reservar. Porcentaje (25 % o 30 %): A-1. Plazo para pagarlo después de confirmar: A-2. | Expresa | 1.4 (P-7) |
| D-44 | 2026-12-18 | Agencia | La agencia vende solo por Instagram y WhatsApp: **no hay reservas reales en el sitio actual que migrar**. Al sistema nuevo pasa solo el catálogo, con los datos de la ronda 2. | Expresa | 1.5 (P-21) |
| D-45 | 2026-12-18 | Agencia | Horarios, días y cierre de reserva en línea por tour según `tours.md`: Acatenango 8:00 am, hasta 7 pm del día anterior, diario; Offroad 4x4 **7:00 am**, hasta 3 pm del día anterior, **lunes a jueves**; Atitlán 5:30 am, hasta 7 pm del día anterior, diario; Pacaya ATV 7:00 am, diario; Pueblos ATV 10:00 am y 2:00 pm, diario. Cierre de los ATV ("un día antes"): A-7. *(ATV resuelto en D-70; forma de guardar el cierre, D-71.)* | Expresa | 2.1 tabla A (P-6) |
| D-46 | 2026-12-18 | Agencia | Rapel en Cascada (7:00 am) y Semuc Champey (8:00 am): hora actual, salidas diarias y cierre 12 horas antes. | Por defecto | 2.1 tabla A (P-6) |
| D-47 | 2026-12-18 | Agencia | Precios y cupos: Acatenango Q650, cupo **40**; Offroad 4x4 **Q2,250 o USD 300** por persona, cupo **30**; Atitlán Q450, Pacaya ATV Q850 por conductor, Pueblos ATV Q600 por conductor, Rapel Q650, Semuc Q1,450, todos con cupo 12. Detalles del Offroad (USD, cupo, regreso): A-6. | Expresa (Acatenango, Offroad) · por defecto (resto) | 2.1 tabla B (P-6, P-3) |
| D-48 | 2026-12-18 | Agencia | Tours ATV: precio por conductor + tarifa de acompañante; Pueblos ATV acompañante **Q300**; máximo un acompañante por cuatrimoto; **cupo contado en cuatrimotos**. Precio del acompañante en Pacaya y edad mínima: A-7. | Por defecto | 2.2 (P-3) |
| D-49 | 2026-12-18 | Agencia | Pueblos en ATV tiene **dos salidas al día (10:00 am y 2:00 pm), cada una con su propio cupo**; el turista elige el horario al reservar. | Expresa | 2.3 (P-6, P-A10) |
| D-50 | 2026-12-18 | Agencia | Punto de encuentro de todos los tours: **la oficina de la agencia**; presentarse **15 minutos antes**. El sitio no ofrece recogida en hotel. Dirección: A-9; caso Pacaya: A-7. | Expresa (oficina) · por defecto (15 min) | 2.4 (P-14) |
| D-51 | 2026-12-18 | Agencia | **Sí hay anticipo.** Aceptan todas las formas de pago: efectivo en quetzales y en dólares, transferencia, depósito, tarjeta en oficina y enlace de pago. El saldo se paga el día del tour antes de salir; los dólares, al tipo de cambio del día que fija la agencia. Porcentaje: A-1. | Expresa (anticipo y formas) · por defecto (saldo y tipo de cambio) | 3.1 (P-2) |
| D-52 | 2026-12-18 | Agencia | La agencia **quiere pago con tarjeta desde el sitio**. *(Resuelto por D-73: Fase 2 y requerimiento adicional con cotización aparte.)* | Expresa | 3.2 (P-19) |
| D-53 | 2026-12-18 | Agencia | La factura se sigue haciendo fuera del sistema; la reserva tiene una casilla "necesito factura". | Por defecto ("no tenemos preferencia") | 3.3 (P-15) |
| D-54 | 2026-12-18 | Agencia | Política de cancelación: cancelaciones y cambios de fecha u horario **hasta 48 horas antes** del tour; si la agencia cancela por clima antes de que el tour se realice, **reembolso del 100 %**; si el tour ya se está realizando y el clima no deja ver o disfrutar lo esperado, **no hay devolución**. Misma regla para todos los tours (no mencionaron excepciones). Cuánto se devuelve cuando cancela el turista: A-4. | Expresa | 4.1 (P-1) |
| D-55 | 2026-12-18 | Agencia | Cambio de fecha: **el precio se mantiene** aunque cambie la fecha; el cambio se pide **hasta 48 horas antes**; después, se aplica un **recargo** (monto: A-5). Un cambio gratis (A-5 b). | Expresa · por defecto (un cambio gratis) | 4.2 (P-8) |
| D-56 | 2026-12-18 | Agencia | Motivos de cancelación: el cliente lo pidió · no pagó · clima o volcán · la agencia canceló · reserva duplicada · reserva falsa · otro. | Por defecto ("no tenemos preferencia") | 4.3 (P-22) |
| D-57 | 2026-12-18 | Agencia | Avisos: al correo principal de la agencia; comprobante al turista desde reservas@ del dominio de la agencia; WhatsApp para turistas **5633-3618**. Faltan el correo y el dominio: A-9. | Por defecto | 5.1 (P-9) |
| D-58 | 2026-12-18 | Agencia | **No hay promociones vigentes** ("tal vez más adelante"). No se carga ninguna; las promociones del sistema anterior no se pasan ni se reactivan. | Expresa | 6.1 (P-24) |
| D-59 | 2026-12-18 | Agencia | **Cortesías del 100 % permitidas, pero solo las confirma alguien del personal de la agencia** (no un código público). Los códigos públicos tienen un descuento máximo del **50 %**. | Expresa (cortesía) · por defecto (50 %) | 6.1 b y 6.2 (P-24, P-25) |
| D-60 | 2026-12-18 | Agencia | "Si se ganó una promoción, cuenta hasta que el cliente haga su tour": la vigencia se mide el **día en que se reserva** y el descuento obtenido se **conserva hasta el tour**, aunque la promoción venza antes del viaje o la reserva cambie de fecha. | Expresa (interpretación, ver nota) | 6.3 (P-26) |
| D-61 | 2026-12-18 | Agencia | Conservar las reservas **5 años**; borrar los datos de marketing de quien no reserva en **3 años**; pedir **confirmación por correo** (un clic) a quien acepta promociones. Faltan razón social, NIT y dirección: A-9. | Por defecto | 7.1 (P-10) |
| D-62 | 2026-12-18 | Agencia | Quien se dio de baja de las promociones **no se vuelve a suscribir** marcando la casilla en otra reserva; solo el personal lo hace desde el panel a pedido del cliente. Confirma D-38. | Por defecto | 7.2 (P-28) |
| D-63 | 2026-12-18 | Agencia | Accesos al panel: **acceso completo solo para los dueños**; quienes atienden reservas ven y gestionan reservas y salidas y registran pagos, pero **no descargan la lista de clientes ni ven las ventas totales**. Vista de guías: más adelante. Lista de personas: A-9. | Por defecto | 8.1 (P-17) |
| D-64 | 2026-12-18 | Agencia | Textos del sitio: el equipo prepara un borrador en español e inglés y la agencia lo aprueba. | Por defecto | 9.1 (P-20) |
| D-65 | 2026-12-18 | Agencia | Reseñas (más adelante): Google y TripAdvisor, solo a quien no pidió dejar de recibir correos. | Por defecto | 9.2 (P-12) |
| D-66 | 2026-12-18 | Agencia | Orden de mejoras después del lanzamiento: 1) recordatorio el día antes, 2) marcar quién llegó, 3) ver la reserva desde el correo, 4) cobro con tarjeta. ~~Choca con D-52~~ *(resuelto por D-73: el cobro con tarjeta sale de este orden; es un requerimiento aparte.)* | Por defecto | 10.1 (P-18) |

**Nota sobre D-60:** se leyó "la promoción cuenta hasta que el cliente haga su tour" como "una vez obtenida, se
respeta hasta el tour". Así funciona hoy (el precio queda fijo al reservar, R19) y solo agrega que un cambio de fecha
no quita el descuento. **No** se leyó como "la promoción vale para cualquier viaje hasta la fecha de fin" ni como
"se puede pedir el descuento después de reservar". Si el líder o la agencia lo leen distinto, se reabre como aclaración.

**Sin decidir (siguen abiertas tras la ronda 2b):** reembolso cuando cancela el turista (A-4), recargo por cambio tardío
(A-5), Offroad (A-6), precio del acompañante de Pacaya y niños (A-7 a, c, aplazadas), punto de encuentro de Pacaya (A-7 d,
aplazada), plazo para pagar el anticipo (A-2 b), datos de A-9 (salvo el dominio), % del cupo retenido (P-27). Ver
`preguntas.md` y `aclaraciones-ronda-2.md`.

## Ronda 2b · 2026-12-21 · Respuestas a las aclaraciones y decisiones técnicas

Quién: **dueño del proyecto** (equipo de desarrollo, respondiendo en nombre de la agencia) o **líder técnico**. Entre
comillas, la respuesta literal del dueño; el resto es la interpretación del líder técnico que se registra como decisión.
Los valores marcados *provisional* se usan para construir y probar, pero falta que la agencia los confirme (ver `preguntas.md`).

| # | Fecha | Quién | Decisión | Fuente |
|---|---|---|---|---|
| D-67 | 2026-12-21 | Dueño del proyecto | **El % de anticipo es un parámetro por tour** (0 a 100; 0 = el tour no pide anticipo). Si el tour no lo define, se usa un valor global **25 %** (*provisional*, falta que la agencia lo confirme). Al crearse, la reserva guarda una copia del % y del monto del anticipo; si después cambia el % del tour o el global, la reserva conserva el suyo. Resuelve la duda 25 % / 30 % (D-43, D-51). | A-1: "eso debería de ser parametrizable para cada viaje, no es que de ley tenga que tener ya definido eso" |
| D-68 | 2026-12-21 | Dueño del proyecto | **El reloj de las 3 horas se detiene de noche:** el plazo de una reserva pendiente solo corre dentro del horario de atención de la agencia, que es configurable: de **8:00 a 20:00** (*provisional*, falta el horario real). Ejemplos: reserva a las 23:00 vence a las 11:00 del día siguiente; a las 19:00 vence a las 10:00 del día siguiente. **Nunca vence después de la hora de salida del tour.** Resuelve P-A14 (qué hace el producto). El plazo para pagar el anticipo tras confirmar (A-2 b) sigue abierto. | A-2 a: "que el reloj se detenga en la noche" |
| D-69 | 2026-12-21 | Dueño del proyecto | **Máximo 4 personas por reserva en línea** (valor global); cada tour puede tener su propio máximo, que reemplaza al global para ese tour. De 5 personas en adelante (o más que el máximo del tour), el sitio ofrece WhatsApp. Reemplaza el valor 5 de D-40. | A-3: "que sean 4 personas, igual eso se puede dejar parametrizado a nivel de BD por cada tour" |
| D-70 | 2026-12-21 | Dueño del proyecto | **Pacaya ATV y Pueblos en ATV cierran la reserva en línea a las 19:00 del día anterior** (las dos salidas de Pueblos, 10:00 y 14:00, cierran a la misma hora). | A-7 b: "hasta las 7 pm" |
| D-71 | 2026-12-21 | Dueño del proyecto | **Nuevo modelo de cierre: "hora fija del día anterior" por tour.** Un tour puede definir que la reserva en línea cierra a una hora fija del día anterior a la salida. Se usa en Acatenango (19:00), Atitlán (19:00), Offroad 4x4 (15:00), Pacaya ATV y Pueblos en ATV (19:00). **Deja sin efecto la aproximación de 11 h para Atitlán**, que ahora cierra a las 19:00 exactas. Resuelve P-A12 (qué hace el producto). | A-7 b + D-45; interpretación del líder técnico |
| D-72 | 2026-12-21 | Dueño del proyecto | **Niños y acompañante en ATV: opcional por ahora, se revisa después.** El acompañante es opcional al reservar; no se definen todavía el precio del acompañante de Pacaya (A-7 a) ni la edad mínima (A-7 c). El punto de encuentro de Pacaya y las instrucciones del viaje (A-7 d) también se ven después. | A-7: "no hemos contemplado aún niños, déjalo como opcional ahorita y después ya revisamos; las instrucciones del viaje y demás lo vemos después" |
| D-73 | 2026-12-21 | Dueño del proyecto | **El pago con tarjeta en línea es Fase 2 y es un requerimiento adicional, fuera del alcance contratado** (se cotiza aparte). En Fase 1 el anticipo se cobra como hoy y se registra a mano (D-2 se mantiene). Cierra P-11. Las preguntas de proveedor y comisión (A-8 b, c) se retoman solo si la agencia lo contrata. | A-8: "podríamos dejar esto para una fase 2; nosotros como desarrolladores no ofrecimos una pasarela de pago, si ellos la quieren ya es otro requerimiento por aparte" |
| D-74 | 2026-12-21 | Dueño del proyecto | **El dominio lo busca y gestiona el equipo técnico**, no la agencia. Los demás datos de A-9 (correo de avisos, dirección de la oficina, datos legales, cuenta bancaria, personas del panel) siguen pendientes de la agencia. | A-9: "no hay dominios ni nada aún, lo tenemos que buscar por la parte técnica" |
| D-75 | 2026-12-21 | Dueño del proyecto | **A-4 queda abierta a propósito:** se mantiene lo decidido en D-54 (48 h; clima antes del tour 100 %; tour en curso sin devolución), pero **no** se decide cuánto se devuelve cuando cancela el turista. | A-4: "dejemos abierta esa pregunta aún" |
| D-76 | 2026-12-21 | Líder técnico | **Varias salidas el mismo día:** cada salida tiene su propia hora y su cupo; un tour puede tener más de una salida por fecha (Pueblos en ATV: 10:00 y 14:00). Se construye ya en una migración nueva. Cierra P-A10 (hora por salida, no dos tours). | Encargo ronda 2b; D-49 |
| D-77 | 2026-12-21 | Líder técnico | **Casilla "necesito factura"** guardada en la reserva. Se construye ya en una migración nueva. Implementa D-53. | Encargo ronda 2b |
| D-78 | 2026-12-21 | Líder técnico | **Motivo de cancelación** guardado en la reserva, con la lista de D-56 y una nota para "otro". Se construye ya en una migración nueva. | Encargo ronda 2b; D-56 |
| D-79 | 2026-12-21 | Líder técnico | **Tope configurable del descuento de un código de promoción, valor inicial 50 %** (`pct_max_descuento_codigo`). Se construye ya en una migración nueva. Implementa la parte de códigos de D-59; la cortesía manual (P-A15) sigue por diseñar. | Encargo ronda 2b; D-59 |
| D-80 | 2026-12-21 | Dueño del proyecto | Nombres de los parámetros nuevos que usará el producto: `tours.pct_anticipo` y `pct_anticipo_defecto` (D-67); `hora_inicio_atencion` y `hora_fin_atencion` (D-68); `tours.max_personas_web` (D-69); `tours.cierre_hora_dia_anterior` (D-71). El arquitecto decide cómo se guardan. | Encargo ronda 2b (interpretación del líder técnico) |
