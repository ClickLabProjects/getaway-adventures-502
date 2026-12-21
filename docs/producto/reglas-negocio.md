# Reglas de negocio

Ronda 2b · 2026-12-21 (respuestas de la agencia del 2026-12-18 y respuestas del dueño a las aclaraciones, D-67 a D-80). Cada regla lleva su etiqueta. Las `[PROPUESTA]` tienen
una pregunta en `preguntas.md` (P-n) o una aclaración en `aclaraciones-ronda-2.md` (A-n).
Las reglas de dinero, cupo y permisos se aplican en el servidor (la API y la base), nunca solo en la pantalla.

Etiquetas: `[ACTUAL]` existe en el sitio actual · `[DECIDIDO]` confirmado por el dueño del proyecto o la agencia ·
`[DECIDIDO por defecto]` la agencia dejó la pregunta en blanco y vale la propuesta del cuestionario ·
`[PROPUESTA]` falta confirmar. **"(en base)"** = ya implementado en la base nueva (`db/migrations/`).
Los datos de cada tour (hora, días, cierre, precio, cupo, acompañante) están en `tours.md`.

## 0. Valores configurables (D-28)
| Valor | Clave en `ga.configuracion` | Hoy en la base | Valor de la agencia | Estado | Se usa en |
|---|---|---|---|---|---|
| Horas que una pendiente retiene cupo (solo cuentan dentro del horario de atención) | `horas_vencimiento_pendiente` | 24 | **3** | `[DECIDIDO]` D-42, D-68 | R21 |
| Hora en que empieza la atención (el reloj de las pendientes corre) | `hora_inicio_atencion` (nueva) | — | **8** (provisional) | `[DECIDIDO]` mecanismo D-68 · valor por confirmar (P-33) | R21 |
| Hora en que termina la atención (el reloj se detiene) | `hora_fin_atencion` (nueva) | — | **20** (provisional) | `[DECIDIDO]` mecanismo D-68 · valor por confirmar (P-33) | R21 |
| Máximo de personas por reserva en línea (global) | `max_personas_reserva_web` | 10 | **4** | `[DECIDIDO]` D-69 | R9 |
| Por tour: máximo propio de personas por reserva en línea (vacío = usa el global) | `tours.max_personas_web` (nueva) | — | vacío en todos | `[DECIDIDO]` D-69 | R9 |
| Máximo de pendientes a la vez por correo o teléfono (misma salida) | `max_pendientes_por_contacto` | 2 | 2 | `[DECIDIDO por defecto]` D-41 | R10 |
| Horas de corte por defecto (si el tour no tiene las suyas) | `horas_corte_defecto` | 12 | 12 | `[DECIDIDO por defecto]` D-46 | R2 |
| % máximo del cupo retenido por pendientes del sitio (rango 10-100) | `pct_max_cupo_pendiente_web` | 60 | sin respuesta | `[PROPUESTA]` P-27 | R10b |
| Por tour: hora de salida y horas de corte | `tours.hora_salida`, `tours.horas_corte` | vacíos | ver `tours.md` | `[DECIDIDO]` D-45, D-46 | R2 |
| Por tour: hora fija de cierre del día anterior (vacío = usa horas de corte) | `tours.cierre_hora_dia_anterior` (nueva) | — | Acatenango, Atitlán, Pacaya ATV, Pueblos ATV 19:00; Offroad 15:00 | `[DECIDIDO]` D-70, D-71 | R2 |
| % de anticipo general (si el tour no define el suyo) | `pct_anticipo_defecto` (nueva) | — | **25** (provisional) | `[DECIDIDO]` mecanismo D-67 · valor por confirmar (P-32) | R32 |
| Por tour: % de anticipo (0-100; 0 = sin anticipo; vacío = usa el general) | `tours.pct_anticipo` (nueva) | — | vacío en todos (por confirmar, P-32) | `[DECIDIDO]` D-67 | R32 |
| Horas antes del tour para cancelar o cambiar de fecha | no existe (clave nueva) | — | **48** | `[DECIDIDO]` D-54, D-55 | R27, R25 |
| % máximo de descuento de un código de promoción | `pct_max_descuento_codigo` (nueva, en construcción) | 100 permitido | **50** | `[DECIDIDO por defecto]` D-59 · configurable D-79 | R19c |

Cada cambio de un valor queda registrado con quién y cuándo. En Fase 1 los cambia una persona del equipo técnico a
pedido de la agencia; en Fase 2, el dueño desde el panel (H-OPE-9).

## 1. Tiempo y fechas
- **R1.** Todas las fechas y horas del negocio ("hoy", vencimientos, cortes) se calculan en hora de Guatemala (UTC-6). `[DECIDIDO]` (en base, D-25)
- **R2.** Una salida se puede reservar en línea hasta su **cierre**, que se calcula así (hora de Guatemala): `[DECIDIDO]` (D-26, D-45, D-46, D-70, D-71)
  1. Si el tour tiene **hora fija de cierre del día anterior**, el cierre es esa hora del día anterior a la fecha de la
     salida. Acatenango, Atitlán, Pacaya ATV y Pueblos en ATV: **19:00**; Offroad 4x4: **15:00**.
  2. Si no, el cierre es la hora de salida − las horas de corte del tour.
  3. Si el tour tampoco tiene horas de corte, se usa el valor por defecto (12 h): Rapel (7:00) cierra a las 19:00 y
     Semuc (8:00) a las 20:00 del día anterior.
  - Ya no se usan las aproximaciones de 11 h (Atitlán) ni 24 h (ATV). `[DECIDIDO]` (D-71)
  - Si un tour tuviera hora fija y horas de corte a la vez, manda la hora fija. `[PROPUESTA]` (P-A20)
  - Si un tour no tiene hora de salida cargada, el cierre se calcula desde las 00:00; **cada tour debe tener su hora antes del lanzamiento**.
  - El personal puede registrar desde el panel una reserva fuera de plazo; el sitio público no. `[DECIDIDO]` (en base)
- **R2b.** Un tour puede tener **varias salidas el mismo día**, cada una con su hora y su propio cupo (Pueblos ATV: 10:00
  y 14:00). El turista elige el horario. Con hora fija de cierre, todas las salidas del día cierran a la misma hora
  (Pueblos ATV: las dos a las 19:00 del día anterior); con horas de corte, cada una según su hora. `[DECIDIDO]` (D-49,
  D-71) · hora por salida en construcción (D-76).
- **R2c.** Cada tour sale solo los días que define la agencia (Offroad 4x4: lunes a jueves; los demás: todos los días).
  Se aplica al generar las fechas en el panel. `[DECIDIDO]` (D-45)
- **R3.** No se puede reservar una salida pasada, ni de un tour o salida inactivos. `[ACTUAL]` · reforzado en la base `[DECIDIDO]`

## 2. Cupo
- **R4.** Cada salida tiene su cupo. Cupos de la agencia: **Acatenango 40, Offroad 4x4 30, los demás 12** (en los ATV,
  12 cuatrimotos por salida). `[DECIDIDO]` (D-47) · Offroad 30: confirmar (A-6).
- **R5.** Ocupan cupo las reservas pendientes no vencidas, confirmadas y pagadas. Las canceladas, las vencidas y las pendientes cuyo plazo ya pasó no ocupan. `[DECIDIDO]` (en base, D-23)
- **R6.** Dos turistas no pueden quedarse con el último lugar. `[DECIDIDO]` (en base, D-24)
- **R7.** Reactivar, cambiar de fecha o aumentar personas solo se permite si hay cupo. Confirmar o marcar pagada una reserva que ya ocupaba lugar nunca se bloquea por cupo. `[DECIDIDO]` (en base, D-24)
- **R8.** El cupo de una salida no puede bajar por debajo de lo ya reservado. `[DECIDIDO]` (en base, D-24)
- **R9.** Máximo **4 personas** por reserva en línea, salvo que el tour tenga su propio máximo (que reemplaza al global
  para ese tour). Si el turista quiere más, el sitio no deja enviar y le ofrece escribir a la agencia por WhatsApp. Las
  reservas del panel no tienen este tope (la base acepta hasta 30). `[DECIDIDO]` (D-69) · En los ATV, el tope cuenta
  personas (conductores + acompañantes) `[PROPUESTA]` (P-29).
- **R10.** Máximo **2 reservas pendientes vigentes a la vez** por el mismo correo o teléfono en la misma salida. `[DECIDIDO por defecto]` (D-41)
- **R10b.** Las reservas sin confirmar hechas en el sitio no pueden retener más del **60 %** del cupo de cada salida
  (con los cupos nuevos: Acatenango 24, Offroad 18, los de 12 → 7). Si se supera, el sitio rechaza e invita a contactar
  a la agencia. `[DECIDIDO]` mecanismo (en base y API, D-39) · valor `[PROPUESTA]` (P-27). La frase de la agencia "a
  partir de pasadas 4 personas" quedó resuelta como el máximo por reserva (D-69), no como este tope.
- **R11.** El formulario público exige la verificación anti-robots invisible (Turnstile). `[DECIDIDO]` (D-20)
- **R11b.** En los tours ATV el cupo se cuenta en **cuatrimotos**: 2 conductores + 1 acompañante ocupan 2 lugares. `[DECIDIDO por defecto]` (D-48) · mecanismo D-34 (falta construir).

## 3. Precios y descuentos
- **R12.** Precios en quetzales, por persona (o por conductor en ATV); una salida puede tener precio especial. La agencia
  indica que **por lo general el precio no cambia con la fecha** (D-55). `[ACTUAL]` / `[DECIDIDO]`
- **R12b.** Offroad 4x4: **Q2,250 por persona, o USD 300** por persona. Si los USD 300 son un precio fijo en dólares o
  una referencia, y si se muestran en el sitio: A-6. Mientras tanto el sitio muestra solo Q2,250 `[PROPUESTA]`.
- **R13.** El total lo calcula el servidor: subtotal = suma de (precio de cada tarifa × cantidad); descuento = subtotal
  × % de la promo, redondeado a centavos; total = subtotal − descuento. `[ACTUAL]` (tarifa única) · varias tarifas `[DECIDIDO]` (D-34)
- **R14.** Tours ATV: precio por **conductor** (una cuatrimoto) + **acompañante** opcional con su propia tarifa; máximo un
  acompañante por cuatrimoto. Pueblos ATV: conductor Q600, acompañante **Q300**. Pacaya ATV: conductor Q850; acompañante
  **aplazado** (A-7 a, D-72): mientras no tenga precio, en línea solo se reservan conductores y el sitio invita a escribir
  por WhatsApp para ir en pareja. Edad mínima y niños: aplazado, no se pide edad (A-7 c, D-72). `[DECIDIDO por defecto]` (D-48, D-72)
- **R15.** Una sola promoción por reserva. `[ACTUAL]`
- **R16.** Una promo es válida si está activa, dentro de su vigencia **el día en que se reserva** (hora de Guatemala),
  con descuento > 0, y es para ese tour o está marcada "para todos los tours". `[ACTUAL]` · `[DECIDIDO]` (D-29, D-60)
- **R16b.** Una vez obtenido, el descuento **se respeta hasta que el cliente haga su tour**: no se pierde si la promoción
  vence antes del viaje ni si la reserva cambia de fecha. `[DECIDIDO]` (D-60)
- **R17.** Si el turista escribió un código, se valida antes de crear la reserva; si no es válido, la reserva no se crea con precio completo sin avisarle. `[PROPUESTA]`
- **R18.** Si se borra un tour, sus promociones se desactivan. `[DECIDIDO]` (en base, D-29)
- **R19.** El precio de una reserva queda fijo al crearla; un cambio de fecha mantiene el precio original. `[ACTUAL]` · `[DECIDIDO]` (D-55)
- **R19b.** **Cortesía (100 %)**: no es un código; la aplica una persona del panel a una reserva concreta, con una
  confirmación extra y un motivo, y queda registrado quién la dio. `[DECIDIDO]` (D-59) · qué roles pueden darla: P-31.
- **R19c.** Un código de promoción (los que se ven en la portada o se comparten) no puede pasar del tope configurable,
  hoy **50 %**. `[DECIDIDO por defecto]` (D-59) · configurable, en construcción (D-79) · la base actual aún permite 100 % `[ACTUAL]`.
- **R19d.** Al lanzar no hay promociones: no se carga ninguna y las del sistema anterior no se pasan. `[DECIDIDO]` (D-58)

## 4. Estados de una reserva
Estados: `pendiente`, `confirmada`, `pagada`, `cancelada` `[ACTUAL]` y `vencida` `[DECIDIDO]` (en base, D-23).
Significado según la agencia (D-43): la agencia **primero confirma que hay cupo** y **después cobra el anticipo**.
Propuesta de lectura de los estados `[PROPUESTA]` (se valida con A-2 b):

| Estado | Qué significa | ¿Ocupa cupo? | ¿Vence? |
|---|---|---|---|
| `pendiente` | El turista reservó; la agencia aún no revisó el cupo. | Sí | A las **3 h de horario de atención** (D-42, D-68) |
| `confirmada` | La agencia confirmó el cupo y pidió el anticipo. El pago (sin pago / anticipo / pagado) se ve aparte, calculado de los pagos registrados (D-33). | Sí | Plazo para pagar el anticipo: A-2 b (hoy no vence) |
| `pagada` | Lo pagado cubre el total. | Sí | No |
| `cancelada` | Cancelada por el turista o la agencia, con motivo. | No | — |
| `vencida` | Pasó el plazo sin que la agencia confirmara. | No | — |

`completada` y `no_show` siguen propuestos para la Fase 2 (H-OPE-7).

```
pendiente ──(agencia confirma cupo)──► confirmada ──(anticipo)──► confirmada con anticipo ──(saldo)──► pagada
    │ 3 h de atención sin confirmar         │ ¿plazo para el anticipo? (A-2 b)
    ▼                                       ▼
 vencida ──(reactivar con cupo)──►   cancelada (con motivo)
```
- **R20.** Toda reserva nueva entra como `pendiente` con una fecha de vencimiento. `[DECIDIDO]` (en base)
- **R21.** Una `pendiente` vence cuando se cumplen **3 horas dentro del horario de atención** (provisional 8:00 a 20:00,
  hora de Guatemala). Fuera de ese horario el reloj se detiene. Al vencer deja de ocupar cupo al instante; un proceso la
  marca `vencida` en pocos minutos. `[DECIDIDO]` (D-42, D-68). Ejemplos con 8:00-20:00:
  - Reserva a las 10:00 → vence a las 13:00 del mismo día.
  - Reserva a las 19:00 → corre 1 h hasta las 20:00 y 2 h desde las 8:00 → vence a las **10:00** del día siguiente.
  - Reserva a las 23:00 (o a las 6:00) → empieza a correr a las 8:00 → vence a las **11:00**.
  - Reserva a las 17:30 → corre 2 h 30 min hasta las 20:00 y 30 min desde las 8:00 → vence a las 8:30 del día siguiente.
  - **Nunca vence después de la hora de salida del tour:** si el cálculo cae después, vence a la hora de salida. `[DECIDIDO]` (D-68)
  - El horario aplica todos los días, incluidos fines de semana y feriados, hasta que la agencia diga otra cosa. `[PROPUESTA]` (P-33)
  - Cambiar el horario o las horas solo afecta a las pendientes nuevas; las ya creadas conservan su vencimiento. `[PROPUESTA]`
  - Vencer antes, al llegar el cierre de la reserva en línea: `[PROPUESTA]` (P-A11). Con el cierre a las 19:00 del día
    anterior y el reloj detenido de noche, una pendiente de las 18:59 puede retener el lugar hasta la mañana del tour.
- **R21b.** Una `confirmada` sin anticipo dentro del plazo que defina la agencia (A-2 b) se libera. `[PROPUESTA]` (P-A13)
- **R22.** `cancelada` y `vencida` pueden volver a `pendiente` o `confirmada` solo si hay cupo (R7). Si vuelve a `pendiente`, recibe un plazo nuevo completo. `[DECIDIDO]` (en base)
- **R23.** Cancelar desde el panel pide confirmación y un motivo: el cliente lo pidió · no pagó · clima o volcán · la
  agencia canceló · reserva duplicada · reserva falsa · otro (con una nota). El motivo queda guardado en la reserva.
  `[DECIDIDO por defecto]` (D-56) · en construcción (D-78)
- **R24.** Cada cambio de estado, fecha, personas, monto o descuento queda en un historial con quién, cuándo y valor anterior. `[PROPUESTA]`
- **R25.** Cambio de fecha: a otra salida del mismo tour con cupo; el código no cambia; **el precio y el descuento se
  mantienen** (D-55, D-60). El turista puede pedirlo **hasta 48 h antes** del tour; **un cambio gratis** (por defecto).
  Con menos de 48 h se aplica un **recargo** cuyo monto falta (A-5). El personal puede hacer el cambio en cualquier
  momento y decidir si cobra el recargo. `[DECIDIDO]` (48 h, precio) · `[PROPUESTA]` (recargo, A-5; el personal decide)
- **R26.** Un doble clic o reintento por red caída no crea dos reservas. `[DECIDIDO]` (en base, D-27)

## 5. Cancelaciones y reembolsos
- **R27.** Política de la agencia (D-54) `[DECIDIDO]`; el texto final se redacta con la agencia (D-64):
  - El turista puede cancelar o cambiar fecha u horario **hasta 48 horas antes** del tour.
  - Si **la agencia cancela por clima** (o volcán, seguridad) antes de que el tour se realice: **reembolso del 100 %**.
  - Si el tour **ya se está realizando** y el clima no deja ver o disfrutar lo esperado: **no hay devolución**.
  - Igual para todos los tours.
  - **Por aclarar (A-4):** cuánto se devuelve si el turista cancela con 48 h o más; si pierde el anticipo con menos de
    48 h o si no se presenta; si las 48 h se cuentan desde la hora de salida (propuesta: sí); si el turista puede elegir
    cambio de fecha en lugar de reembolso cuando cancela la agencia. Propuesta mientras tanto `[PROPUESTA]`: con 48 h o
    más, reembolso total del anticipo o cambio de fecha; con menos de 48 h o no se presenta, se pierde el anticipo.
- **R28.** Aplica la política vigente el día de la reserva; se muestra antes de reservar y en el comprobante; la reserva guarda la versión aceptada. `[DECIDIDO]` (D-36)
- **R29.** Los reembolsos se registran (monto, método, fecha, quién) aunque se hagan fuera del sistema. `[DECIDIDO]` (D-33)

## 6. Pagos y anticipos
- **R30.** Fase 1: la reserva se hace sin pagar; la agencia confirma el cupo y después cobra el anticipo por las formas
  de R31. `[DECIDIDO]` (D-43) · El pago con tarjeta **en el sitio** (pedido por la agencia, D-52) es **Fase 2 y un
  requerimiento adicional fuera del alcance contratado**, con cotización aparte. `[DECIDIDO]` (D-73)
- **R31.** Formas de pago: efectivo en quetzales, efectivo en dólares, transferencia, depósito, tarjeta en la oficina y
  enlace de pago. `[DECIDIDO]` (D-51) · datos bancarios que se muestran al turista: A-9.
- **R32.** Anticipo para asegurar el lugar: un **% del total** que define cada tour (0 a 100; 0 = sin anticipo). Si el
  tour no lo define, se usa el % general, hoy **25 %** (provisional, P-32). Se cobra **después** de que la agencia
  confirma el cupo. El saldo se paga el día del tour, antes de salir. `[DECIDIDO]` (D-43, D-51, D-67)
  - Al crearse, la reserva guarda una **copia del % y del monto** del anticipo; cambiar después el % del tour o el
    general no cambia las reservas ya hechas. `[DECIDIDO]` (D-67)
  - Ejemplo: Acatenango, 2 personas, total Q1,300, 25 % → anticipo Q325, saldo Q975.
  - Tour con 0 %: la confirmación no pide anticipo; todo se paga el día del tour. `[DECIDIDO]` (D-67)
- **R32b.** El anticipo se calcula sobre el **total con descuento** y se redondea a centavos; una cortesía (total Q0)
  no tiene anticipo. Si después cambian las personas, el monto se recalcula con el % guardado; un cambio de fecha
  conserva el % y el monto. `[PROPUESTA]` (P-34)
- **R33.** Cada pago se registra con monto, moneda, método, fecha y quién; los pagos no se editan ni se borran: una corrección es un registro nuevo. La reserva pasa a `pagada` cuando lo pagado cubre el total. `[DECIDIDO]` (D-33)
- **R34.** Los dólares se reciben al tipo de cambio del día que fija la agencia; el personal lo anota en cada pago. `[DECIDIDO por defecto]` (D-51) · ¿precio fijo en USD del Offroad? (A-6)
- **R34b.** Recargo por pagar con tarjeta: se define solo si la agencia contrata el pago con tarjeta (D-73).
- **R34c.** La factura se hace fuera del sistema; la reserva tiene una casilla opcional "necesito factura" que ve el personal. `[DECIDIDO por defecto]` (D-53) · en construcción (D-77)

## 7. Datos personales y consentimiento
- **R35.** Para reservar se piden solo nombre, correo, teléfono/WhatsApp, personas, notas opcionales y la casilla "necesito factura". `[ACTUAL]` / `[DECIDIDO por defecto]` (D-53)
- **R36.** El turista acepta el aviso de privacidad y la política de cancelación al reservar (casilla obligatoria con enlaces). `[PROPUESTA]`
- **R37.** El consentimiento de marketing es opcional, desmarcado por defecto, y vale la **decisión más reciente** del cliente, con la excepción de R37b. `[DECIDIDO]` (en base, D-30, D-38)
- **R37b.** Si el cliente se dio de baja, marcar la casilla en una reserva nueva **no** lo vuelve a suscribir; solo el personal desde el panel, a pedido del cliente. `[DECIDIDO por defecto]` (en base, D-38, D-62)
- **R37c.** Quien acepta promociones debe **confirmarlo con un clic en su correo**; hasta entonces no recibe marketing. `[DECIDIDO por defecto]` (D-61)
- **R38.** Cada mensaje de marketing incluye forma de darse de baja; la baja se aplica en todos los canales. `[PROPUESTA]`
- **R39.** El cliente puede pedir que se borren sus datos: se anonimizan sus reservas (se conservan montos y fechas). `[PROPUESTA]` (procedimiento; el plazo de conservación ya está decidido)
- **R40.** Solo el personal del panel ve datos de clientes; **exportar clientes y ver ventas totales es solo para los dueños** (D-63). Los datos personales nunca se guardan en los registros técnicos del servidor. `[DECIDIDO por defecto]`
- **R41.** Las reservas se conservan **5 años**; los datos de marketing de quien no reserva en **3 años** se borran. `[DECIDIDO por defecto]` (D-61)
- **R42.** "Mi reserva" (Fase 2) da acceso solo con un enlace de un solo uso enviado al correo de la reserva, que vence en 24 h. `[DECIDIDO]` (D-35)
- **R42b.** No se migran reservas ni clientes del sitio actual: la agencia no recibió reservas reales por él. `[DECIDIDO]` (D-44)

## 8. Acceso al panel
- **R43.** Nadie puede crearse una cuenta del panel por su cuenta; el alta la hace el equipo técnico (Fase 1) o el dueño (Fase 2). `[DECIDIDO]` (D-37)
- **R44.** Entrar al panel exige contraseña y segundo factor (app autenticadora). `[DECIDIDO]` (D-37)
- **R45.** Quitar el acceso a una persona tiene efecto inmediato. `[DECIDIDO]` (D-16)
- **R46.** Acceso completo solo para los dueños; quien atiende reservas ve y gestiona reservas y salidas y registra
  pagos, sin exportar clientes ni ver ventas totales. `[DECIDIDO por defecto]` (D-63) · personas: A-9 f.
