# Base de datos (PostgreSQL portable, esquema `ga`)

## Carpetas
- `migrations/`: migraciones de dbmate (`AAAAMMDDHHMMSS_nombre.sql`, con `-- migrate:up` / `-- migrate:down`).
- `bootstrap/roles.sql`: roles de base de datos. Se corre una vez por ambiente, a mano, fuera de las migraciones.
- `datos/catalogo-tours.sql`: catálogo real de los 7 tours y generación de salidas (producción y local).
- `seed/local.sql`: datos de ejemplo falsos, solo para desarrollo local (promo de prueba). No destructivo y re-ejecutable.
- `legacy/`: volcado real del Supabase anterior. Solo referencia, NO se ejecuta.
- `.env.local.example`: URL local de ejemplo. Copia a `db/.env.local` (ignorado por git).

Roles: `ga_owner` (NOLOGIN, dueño del esquema), `ga_migrator` (login, hace `SET ROLE ga_owner` en cada migración),
`ga_app` (la API; search_path `ga`, `statement_timeout` 15s, `idle_in_transaction_session_timeout` 30s), `ga_lectura` (solo SELECT).
Los permisos por tabla se otorgan en cada migración (no en `roles.sql`): `ga_app` hace SELECT/INSERT/UPDATE en
reservaciones y nunca DELETE; tampoco DELETE en tours, salidas, promociones ni usuarios_panel (baja = `activo = false`); en `pagos`, `reservaciones_historial` y `auditoria` solo SELECT e INSERT; no crea tablas ni ve `ga_meta`.
Los privilegios por omisión de tablas futuras son solo SELECT: cada migración nueva debe otorgar el resto.
La tabla de versiones de dbmate vive en `ga_meta.schema_migrations` (esquema de `ga_migrator`, inaccesible para la API).

## Levantar la base local
Si el 5432 está ocupado, usa `GA_DB_PORT=5433` en todos los comandos y ese puerto en `db/.env.local`.

```
cp db/.env.local.example db/.env.local     # una vez
npm run db:local:up                        # 1. docker compose (Postgres 17)
npm run db:local:roles                     # 2. roles (contraseñas falsas locales)
npm run db:local:migrate                   # 3. migraciones
npm run db:local:seed                      # 4. datos de ejemplo
```
Otros: `db:local:status`, `db:local:rollback` (deshace la última), `db:local:reset` (borra y recrea solo la base local;
después repite roles, migrate y seed). Estos scripts nunca leen el `.env` de la raíz ni usan una `DATABASE_URL` del shell:
`scripts/db-local.mjs` lee `db/.env.local`, aborta si el host no es local y pasa la URL a dbmate con `--url`.
La API en local usa `ga_app` (`postgres://ga_app:ga_app_local_falsa@localhost:5433/ga_dev`).

Las variables `-v pass_*` de `roles.sql` son solo para el flujo local (claves falsas). En ambientes remotos
(Lightsail/RDS/Supabase) corre `roles.sql` SIN variables, con un rol con CREATEROLE (no necesita superusuario; PostgreSQL 16+),
y luego pon cada clave en psql interactivo con `\password ga_migrator`, `\password ga_app` y `\password ga_lectura`:
nunca claves en la línea de comandos ni en el SQL. Paso pendiente para Lightsail: `revoke connect on database <base> from public;`.
En producción la API exige `sslmode=verify-full` en `DATABASE_URL` (ver `apps/api/.env.example`).

## Regla de oro
Una migración ya aplicada en cualquier ambiente NUNCA se edita: se crea una nueva. El `migrate:down` conserva el
esquema `ga` (lo crea `roles.sql`) para no perder los permisos por omisión.

## Diferencias con el esquema real de Supabase
| Real (Supabase) | Aquí | Por qué |
|---|---|---|
| `public.ga_tours`, `ga_salidas`, `ga_reservaciones`, `ga_promociones` | `ga.tours`, `salidas`, `reservaciones`, `promociones` | Todo en el esquema `ga`, sin prefijo |
| Vista `ga_clientes` con `security_invoker` | `ga.clientes` sin esa opción | Era para RLS; ahora mandan los permisos de rol |
| `ga_admins(user_id → auth.users)` | `ga.usuarios_panel(cognito_sub, email, rol, activo, creado_en)` | Login con Cognito y roles del panel |
| Funciones `ga_crear_reservacion`, `ga_validar_promo`, `ga_salidas_disponibles`, `ga_es_admin` | No se recrean | La lógica pasa a la API |
| Políticas RLS y `ENABLE ROW LEVEL SECURITY` | No existen | La API decide permisos; roles de BD limitan el acceso |
| Tabla de versiones en `public.schema_migrations` (dbmate por omisión) | `ga_meta.schema_migrations` | Fuera del alcance de la API |
| GRANT a `anon`/`authenticated`/`service_role` | Roles `ga_owner/migrator/app/lectura` | Sin roles de Supabase |
| Nombres de constraints/índices `ga_<tabla>_...` | `<tabla>_...` (p. ej. `reservaciones_estado_check`) | Se quita el prefijo; la lógica es idéntica |
| Políticas de Storage `ga-media` | No existen | Imágenes irán a S3 |
| Bugs conocidos (FK `promociones.tour_id` en `set null`, cupo, fechas con `current_date`, consentimiento) | Se conservan | Se corrigen en otra migración |

## Valores pendientes de confirmar por el comercio
La tabla `ga.configuracion` guarda valores de negocio que el comercio aún no confirma (`pendiente_confirmar = true`).
Se leen con `ga.config_int('<clave>')`. La API (`ga_app`) solo puede actualizar las columnas `valor` y `pendiente_confirmar`
(no crear, borrar ni renombrar claves). Cada cambio queda en `ga.configuracion_historial`; la API fija quién lo hizo con
`set local ga.actor = '<id>'` dentro de la transacción. El valor es siempre un entero JSON dentro del rango de su clave.

| Clave | Valor inicial | Rango | Qué controla |
|---|---|---|---|
| `horas_vencimiento_pendiente` | 3 | 1-168 | Horas de atención que una reservación pendiente retiene cupo antes de vencer (ver `ga.calcular_expira`) |
| `max_personas_reserva_web` | 4 | 1-30 | Máximo de personas por reservación web (cada tour puede fijar `max_personas_web`) |
| `max_pendientes_por_contacto` | 2 | 1-20 | Máximo de pendientes vigentes por contacto |
| `horas_corte_defecto` | 12 | 0-168 | Horas antes de la salida en que cierra la reserva (cada tour puede fijar `horas_corte`) |
| `pct_max_cupo_pendiente_web` | 60 | 10-100 | % del cupo de una salida que pueden retener las pendientes (sin pagar) de la web; la API rechaza con `GA_CUPO_RETENIDO` |
| `hora_inicio_atencion` | 8 | 0-23 | Hora (Guatemala) en que empieza la atención; fuera de [inicio, fin) el plazo de una pendiente no corre |
| `hora_fin_atencion` | 20 | 1-24 | Hora en que termina la atención; si es menor o igual al inicio no hay pausa |
| `pct_anticipo_defecto` | 25 | 0-100 | % de anticipo si el tour no define `pct_anticipo` (0 = sin anticipo) |
| `pct_max_descuento_codigo` | 50 | 0-100 | Descuento máximo de un código de promoción; un trigger rechaza más con `GA005` |

Cambiar un valor (al confirmarlo se marca como confirmado):
```
update ga.configuracion set valor = '48', pendiente_confirmar = false
where clave = 'horas_vencimiento_pendiente';
```

Parámetros por tour (null = usa la clave global): `tours.max_personas_web`, `tours.pct_anticipo`,
`tours.cierre_hora_dia_anterior` (si existe, la reserva cierra a esa hora del día anterior a la salida, hora de Guatemala,
y manda sobre `horas_corte`). `salidas.hora` (null = `tours.hora_salida`) permite varias salidas el mismo día: la unicidad
es `(tour_id, fecha, coalesce(hora, '00:00'))`. Cancelar una reservación exige `motivo_cancelacion` (y `nota_cancelacion`
si es `otro`); las canceladas anteriores a la migración quedaron con motivo `otro`.

## Promociones huérfanas (migración de correcciones de negocio)
La migración NO deduce el alcance de las promociones existentes: todas quedan con `aplica_todos = false` y las que no
tenían tour (`tour_id is null`) se desactivan, porque eran huérfanas del bug de borrado de tours. El dueño debe revisar
`select codigo, titulo, activo from ga.promociones where not activo and tour_id is null;` y reactivar a mano las que de
verdad son globales: `update ga.promociones set aplica_todos = true, activo = true where codigo = '<CODIGO>';`.
Una promo activa debe tener tour o `aplica_todos` (lo exige un CHECK). Al borrar un tour, sus promos quedan inactivas.

## Reglas de concurrencia y plazos (para la API)
- La API opera en READ COMMITTED. El trigger de cupo rechaza otro nivel de aislamiento.
- Debe reintentar ante `40P01` (deadlock) y `40001`. Para evitar deadlocks, bloquea primero las salidas (ordenadas por id)
  y luego las reservaciones.
- Códigos que lanzan los triggers: `GA001` `GA_CUPO_INSUFICIENTE` (detail JSON con `disponibles`), `GA002`
  `GA_CUPO_MENOR_A_OCUPADO`, `GA003` `GA_SALIDA_CERRADA`, `GA004` `GA_FUERA_DE_PLAZO`, `GA005` `GA_DESCUENTO_EXCEDE_TOPE` (detail JSON con `max`).
- Al INSERTAR una reservación que ocupa lugar, la base rechaza salidas inactivas y reservas pasado el cierre
  (`ga.cierre_reserva`). Solo para el personal del panel, la API puede saltarse el plazo (no la salida inactiva) con
  `set local ga.permitir_fuera_de_plazo = 'on'` dentro de la transacción.
- Confirmar o pagar una reservación en una salida ya sobrevendida está permitido: solo se revalida cuando sube la ocupación.

## Consentimiento de promociones (`ga.clientes.acepta_promos`)
- Sin ninguna baja: gana la decisión más reciente entre `consentimientos` y `reservaciones.acepta_promos`.
- Con una baja (`origen = 'baja'`) para ese correo: la baja solo la anula un consentimiento POSTERIOR con `origen = 'panel'`
  (o un futuro doble opt-in). Ni una reservación con `acepta_promos = true` ni un consentimiento `origen = 'reserva'` la anulan.
- La API guarda `version_aviso` (variable `VERSION_AVISO_PRIVACIDAD`) en el consentimiento que crea al reservar.

## Idempotencia de reservaciones
`reservaciones.client_ref` (UUID v4 de la cabecera `Idempotency-Key`, único) y `reservaciones.cuerpo_hash` (SHA-256 del cuerpo
normalizado sin el token del captcha): la misma clave con otro cuerpo da `GA_IDEMPOTENCIA_CONFLICTO`.

## Revertir la migración de correcciones de negocio
`db:local:rollback` de `20261124120000_correcciones_negocio` falla con `down destructivo: respaldar antes` si hay filas en
`consentimientos`, `configuracion_historial` o reservaciones `vencida`. No se revierte en producción sin respaldo.

## Carga del catálogo en producción
`db/datos/catalogo-tours.sql` carga los 7 tours reales (precios, horas, cierre, cupos) y genera las salidas. Lo corre
una persona con el rol dueño/migrador (nunca la API), después de migrar y de crear los roles:
```
psql "<URL de ga_migrator>" -v ON_ERROR_STOP=1 -v dias=90 -f db/datos/catalogo-tours.sql
```
Es re-ejecutable: no duplica salidas, solo sube cupos y desactiva las salidas de Offroad de viernes a domingo que no
tengan reservas (si las tienen, avisa con `NOTICE`). Para extender el calendario, vuelve a correrlo con más días.
Por defecto NO toca los tours que ya existen (no pisa lo editado en el panel). Solo con `-v actualizar_tours=1` reescribe
textos, imágenes, precio y horas de los 7 tours (carga corregida a propósito).
En local, `db:local:seed` lo concatena (con `actualizar_tours=1`) antes de `seed/local.sql`.

## Panel, Fase 1 (`20261222120000_panel_fase1`)
Diseño en `docs/arquitectura/api-panel.md`. Resumen de lo que la base garantiza:
- **Actor:** la API fija `ga.actor` (`web`, `panel:<sub>`, `sistema:<x>`) en cada transacción. Los triggers de estado, historial,
  pagos y `anonimizar_cliente` fallan (P0001) si está vacío. La auditoría genérica (tours, salidas, promociones, usuarios) anota
  `sin_actor` en vez de fallar, para no romper scripts de operación (`make-admin`). Los scripts de carga fijan su propio actor.
- **Reservaciones:** `origen`, `idioma`, `precio_unitario_q`, `precio_acompanante_q`, `acompanantes`, `descuento_pct`,
  `confirmada_en`, `cambios_fecha` (la sube un trigger al cambiar `salida_id`), cortesía, `anonimizada_en`, `actualizado_en`.
  `personas` es lo que cuenta el cupo (conductores o vehículos en los ATV); `acompanantes <= personas` y solo si el tour tiene
  `precio_acompanante_q`. Total = personas × precio_unitario + acompanantes × precio_acompanante, menos el descuento.
  Las reservaciones anteriores se respaldaron con precio por persona y % de descuento derivados de lo guardado, y las `pagada` con
  un pago `MIGRACION-PAGO-PREVIO` (método transferencia, desconocido).
- **Estados (GA006):** pendiente → confirmada | cancelada | vencida (solo si venció); confirmada → cancelada | pagada (solo con
  pagado neto >= total); pagada → cancelada | confirmada (solo si queda saldo); cancelada → pendiente | confirmada (borra motivo y nota,
  revalida cupo); vencida → pendiente | confirmada | cancelada. Cancelar exige motivo (GA007). Cambio de salida: mismo tour, activa (GA003)
  y futura (GA008); no sobre canceladas ni vencidas (GA006).
- **Pagos (`ga.pagos`, solo INSERT):** `tipo` pago | reembolso | anulacion. Un pago solo entra sobre confirmada o pagada (GA006) y no
  puede pasar del saldo sin `set local ga.confirmar_excedente = 'on'` (GA011); un reembolso no supera lo pagado neto (GA009); anular
  copia reservación, método y montos del pago original (lo que mande el cliente se ignora), no se puede anular dos veces (GA010) ni dejar
  el neto en negativo (GA009). Un trigger recalcula confirmada/pagada. Vista `ga.reservas_saldo` (`pagado_neto_q`, `saldo_q`, `estado_pago`).
- **Historial y auditoría:** `ga.reservaciones_historial` (trigger; sin valores de datos personales, solo el nombre del campo que cambió)
  y `ga.auditoria` (trigger en tours, salidas, promociones y usuarios; la API agrega exportaciones y desactivaciones).
- **Tours:** `unidad_cupo` (personas | vehiculos), `precio_acompanante_q`, `dias_semana` (ISO, 1 = lunes), `horas_salida`, `cupo_defecto`,
  `actualizado_en` (para `If-Match`).
- **Último dueño:** no se puede desactivar, cambiar de rol ni borrar al último dueño activo (GA013).
- **`ga.clientes`:** lo pagado sale de `pagos`, las vencidas no suman, los anonimizados no aparecen; `viajeros` suma `personas + acompanantes`.
- **`ga.anonimizar_cliente(email)`:** única función `security definer`; solo `ga_app` puede ejecutarla. Reemplaza nombre, correo, teléfono y
  notas de todas las reservaciones del cliente (y su correo en `consentimientos`) por valores neutros; rechaza con GA014 si tiene una
  reservación futura activa; deja su propia fila en `ga.auditoria` (no hace falta que la API la repita).
- **Rollback:** falla con `down destructivo` si hay pagos reales, historial, auditoría, reservaciones del panel o parámetros ATV/salidas.
- **Pagos migrados:** las reservaciones `pagada` anteriores quedan con un pago `MIGRACION-PAGO-PREVIO` de método `desconocido`;
  ese método se excluye de los reportes de caja. El tipo de cambio de pagos en USD debe estar entre `tipo_cambio_min` y `tipo_cambio_max`
  (configuración) y `monto_q` lo calcula la base; `recibido_el` va de hoy a 30 días atrás.
- **Estado y total:** `confirmada`/`pagada` se derivan siempre de `pagado_neto >= total_q`. Una reservación nace `pendiente` o `confirmada`
  (`pagada` solo como cortesía). La cortesía la fija un dueño activo (`cortesia_por` = actor); `anonimizar_cliente` también exige un dueño activo.
