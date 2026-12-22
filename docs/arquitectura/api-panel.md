# API del panel (Fase 1)

Propuesta del `arquitecto` (2026-12-21), decidida por el líder y el dueño. Base: `docs/producto/` (fases, roles,
historias) y `backend-propio-aws.md`. Todas las rutas van bajo `/api/v1/panel`. Roles: D = dueno, A = admin,
P = personal. `guia` no tiene rutas en la Fase 1 (la guarda niega por omisión).

## Decisiones del dueño (2026-12-21)
- Cortesías (total Q0): **solo el dueño** (cierra P-31).
- Tarifas de ATV (conductor y acompañante): **en esta misma migración**.
- Recargo por cambio tardío (A-5 abierta): **solo avisar** (`cambio_tardio`, `cambios_previos`); el recargo se cobra fuera del sistema.
- Una reserva creada desde el panel nace `confirmada` (opción `pendiente`). No se aceptan pagos sobre una `pendiente`.
  Una cortesía de Q0 pasa sola a `pagada`. Editar la configuración desde el panel queda para la Fase 2.

## Ya hecho (E0)
Usuarios del panel leídos de `ga.usuarios_panel` en cada petición (inactivo = 403). `DbService.enTransaccion(actor, fn)`
fija `ga.actor` (`web`, `panel:<sub>`, `sistema:<proceso>`). Traductor único SQLSTATE → GA_* en
`plataforma/errores/traductor-sql.ts`. SQLSTATE reservados: GA006 transición inválida (409), GA007 motivo requerido
(422), GA008 salida pasada (409), GA009 reembolso excede (422), GA010 pago ya anulado (409), GA011 excedente sin
confirmar (422), GA012 conflicto de versión (409), GA013 último dueño (409), GA014 reserva futura activa (409).

## Endpoints
| Módulo | Método y ruta | Rol | Regla clave |
|---|---|---|---|
| panel-reservas | GET `/reservas?estado&tour_id&salida_id&desde&hasta&q&vista=por_confirmar\|esperando_anticipo&cursor&limite≤100` | P | Cursor `(created_at,id)`. Una pendiente con `expira_at<=now()` se muestra como `vencida` |
| | GET `/reservas/:id` | P | Con saldo, pagos e historial |
| | GET `/salidas/:id/viajeros` | P | Sin correos; ocupación contra cupo; saldo por reserva |
| | POST `/reservas` (Idempotency-Key) | P | Sin captcha, sin tope web (máx. 30), sin el 60 % retenido; `ga.permitir_fuera_de_plazo='on'`; guarda `origen`; nace `confirmada` salvo que pida `pendiente` |
| | POST `/reservas/:id/confirmar` | P | pendiente o vencida → confirmada (el trigger revisa el cupo) |
| | POST `/reservas/:id/cancelar` `{motivo,nota?}` | P | Lista D-56. Sugiere 100 % de reembolso solo si el motivo es clima o agencia |
| | POST `/reservas/:id/reactivar` `{estado}` | P | Solo con cupo |
| | POST `/reservas/:id/cambiar-salida` `{salida_id}` | P | Mismo tour, salida futura y activa; precio y descuento se mantienen; devuelve `cambio_tardio` (<48 h) y `cambios_previos` |
| | POST `/reservas/:id/personas` `{personas, acompanantes?}` | P | Recalcula con los precios y el % de descuento guardados; recalcula el anticipo con el % guardado |
| | POST `/reservas/:id/cortesia` `{motivo, confirmar:true}` | D | Total Q0; pasa a `pagada`; no toca el cupo |
| | GET `/reservas/export.csv` | A | Escapa `= + - @`; deja auditoría |
| pagos | POST `/reservas/:id/pagos` (Idempotency-Key) | P | `{metodo, moneda, monto, tipo_cambio?, referencia?, recibido_el, confirmar_excedente?}`; solo sobre confirmada o pagada; la BD recalcula el estado |
| | POST `/pagos/:id/anular` `{motivo}` | A | Fila nueva; el original no se toca |
| | POST `/reservas/:id/reembolsos` `{monto_q, metodo, motivo}` | A | Nunca más que lo pagado neto |
| panel-catalogo | GET `/tours`, GET `/tours/:id` | P | |
| | POST `/tours`, PATCH `/tours/:id` | A | `If-Match` con `actualizado_en`; sin DELETE (baja = `activo=false`) |
| | GET `/tours/:id/salidas?desde&hasta` | P | |
| | POST `/tours/:id/salidas/generar` `{desde,hasta,dias_semana[],horas[],cupo}` | P | Máx. 366 días; `on conflict do nothing`; devuelve creadas y omitidas |
| | PATCH `/salidas/:id` `{cupo?,hora?,activo?}` | P | El cupo no baja de lo ocupado; al cerrar avisa cuántas reservas activas tiene |
| panel-promociones | GET `/promociones`, GET `/promociones/:id` | P | |
| | POST `/promociones`, PATCH `/promociones/:id` | A | Sin DELETE; tope GA005 |
| clientes | GET `/clientes?segmento&acepta&q&cursor` | P | |
| | POST `/clientes/consentimiento` `{email, acepta}` | P | `origen='panel'` |
| | POST `/clientes/anonimizar` `{email}` | D | Rechaza si tiene una reserva futura activa (GA014) |
| | GET `/clientes/export.csv` | A | Auditoría |
| dashboard | GET `/dashboard/ocupacion?dias=14` | P | |
| | GET `/dashboard/ventas?periodo=30d\|90d\|12m\|todo` | A | Ventas, cobrado neto, por cobrar, anticipos por cobrar, cortesías, tasa de cancelación; todo en SQL |
| panel-config | GET `/configuracion`, GET `/configuracion/historial` | A | Edición: Fase 2 |
| | GET `/usuarios`, POST `/usuarios/:sub/desactivar` | D | No se puede quitar al último dueño (GA013); altas a mano (D-37) |

## Cambios de base (migración `20261222120000_panel_fase1.sql`)
1. **Reservaciones:** `origen` (web, whatsapp, instagram, oficina, telefono; por defecto web), `idioma` (es, en),
   `precio_unitario_q`, `descuento_pct` (con backfill), `confirmada_en`, `cambios_fecha int default 0` (lo incrementa un
   trigger al cambiar `salida_id`), `cortesia_motivo`, `cortesia_por`, `cortesia_en`, `anonimizada_en`, `actualizado_en`.
   CHECK `cortesia_en is null or (total_q = 0 and cortesia_motivo is not null)`. Índices `(created_at desc, id)`,
   parcial `(expira_at) where estado='pendiente'`, `(estado, confirmada_en)`. El 60 % retenido cuenta solo `origen='web'`.
2. **ATV:** `tours.precio_acompanante_q numeric null` (null = el tour no admite acompañante) y
   `tours.unidad_cupo` ('personas' | 'vehiculos'). En la reserva, `personas` = conductores o vehículos (es lo que cuenta
   el cupo) y `acompanantes int not null default 0`, con CHECK `acompanantes <= personas` y un trigger que exige
   `acompanantes = 0` si el tour no tiene `precio_acompanante_q`. Copia `precio_acompanante_q` en la reserva.
   Total = personas × precio_unitario + acompanantes × precio_acompanante, menos descuento. El tope web de personas
   cuenta `personas` (vehículos) hasta que se resuelva P-29.
3. **Máquina de estados** (trigger BEFORE UPDATE OF estado; otra transición → GA006; sin `ga.actor` falla):
   pendiente → confirmada | cancelada* | vencida (solo si venció) · confirmada → cancelada* | pagada (solo si
   pagado_neto ≥ total) · pagada → cancelada* | confirmada (solo si una anulación o un reembolso deja saldo) ·
   cancelada → pendiente | confirmada (el cupo se revalida; motivo y nota vuelven a null) · vencida → pendiente |
   confirmada | cancelada*. (* exige motivo.)
4. **Cambio de salida** (trigger): destino del mismo tour, activo y futuro; la reserva no puede estar cancelada ni
   vencida (GA008).
5. **`ga.pagos`** (solo se agregan filas): `tipo` (pago, reembolso, anulacion), `anula_pago_id` (unique), `metodo`
   (efectivo_q, efectivo_usd, transferencia, deposito, tarjeta_oficina, enlace_pago), `moneda` (GTQ, USD), `monto > 0`,
   `tipo_cambio`, `monto_q > 0` (USD: `monto_q = round(monto × tc, 2)`; GTQ: igual a monto), `referencia`, `recibido_el`,
   `motivo` (obligatorio en reembolso y anulación), `client_ref unique`, `registrado_por` (de `ga.actor`), `creado_en`.
   BEFORE INSERT bloquea la reserva, rechaza reembolsos mayores a lo pagado (GA009), pagos sobre estados que no sean
   confirmada o pagada, y anulaciones repetidas (GA010). AFTER INSERT recalcula el estado. Vista `ga.reservas_saldo`
   (`pagado_neto_q`, `saldo_q`, `estado_pago`). `ga_app`: solo SELECT e INSERT.
6. **Auditoría:** `ga.reservaciones_historial` (actor, acción, `cambios jsonb` sin valores de datos personales,
   motivo), escrito por trigger; `ga.auditoria` genérica para tours, salidas, promociones y usuarios, más filas que
   inserta la API (exportar, anonimizar, desactivar). `ga_app`: solo SELECT e INSERT.
7. **Tours:** `dias_semana smallint[]`, `horas_salida time[]`, `cupo_defecto int`, `actualizado_en`.
8. **Permisos:** quitar a `ga_app` el DELETE sobre tours, salidas, promociones y usuarios_panel. Trigger que impide
   quedarse sin un dueño activo (GA013).
9. **Vista `ga.clientes`:** lo pagado sale de `pagos`; las vencidas no suman; excluye anonimizados.
10. **`ga.anonimizar_cliente(email)`:** `security definer` acotada, solo para `ga_app`; rechaza con GA014 si hay reserva
    futura activa.

## Matriz de permisos
| Acción | D | A | P | guia |
|---|---|---|---|---|
| Reservas: ver, crear, confirmar, cancelar, reactivar, cambiar salida o personas | si | si | si | no |
| Viajeros, ocupación, registrar pago, generar o editar salidas (sin precio) | si | si | si | no |
| Anular pago, reembolsar, editar tours, precios y promociones, ventas, exportar | si | si | no | no |
| Cortesía, anonimizar, usuarios | si | no | no | no |
| Configuración (ver) | si | si | no | no |

## Orden de trabajo
E0 hecho → E1 migración (dev-backend) + pruebas SQL (dev-pruebas) + `seguridad` → en paralelo, cada uno en su carpeta:
E2 panel-reservas, E3 pagos, E4 panel-catalogo, E5 panel-promociones, E6 clientes y dashboard, E7 panel-config →
E8 matriz de autorización de todas las rutas y OpenAPI (dev-pruebas, un solo responsable).

Fuera de la Fase 1: asistencia y no-show, editar configuración, alta de usuarios desde el panel, vista del guía,
recargo automático, pago con tarjeta, limpieza a 3 y 5 años. Pendiente de la agencia: A-2 b (plazo del anticipo; por
ahora solo se ordena por `confirmada_en`), A-4 (monto libre de reembolso hasta lo pagado).
