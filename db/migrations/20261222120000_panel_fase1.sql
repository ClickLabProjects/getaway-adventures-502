-- migrate:up
-- Panel, Fase 1 (docs/arquitectura/api-panel.md, "Cambios de base"): origen e idioma de la reserva, tarifas de ATV,
-- máquina de estados, cambio de salida, pagos (solo se agregan filas), historial y auditoría, parámetros de
-- generación de salidas, permisos, último dueño, vista de clientes y anonimización.
-- Solo `ga.anonimizar_cliente` es security definer. Los triggers de estado, historial y pagos exigen `ga.actor`
-- (la API lo fija en cada transacción); los de auditoría genérica usan 'sin_actor' si falta (scripts de operación).
set role ga_owner;
select set_config('ga.actor', 'migracion:20261222120000', true);

-- 0. Configuración: rango válido del tipo de cambio USD -> GTQ ---------------------------------------------------
alter table ga.configuracion drop constraint configuracion_clave_check, drop constraint configuracion_valor_check;
alter table ga.configuracion
    add constraint configuracion_clave_check check (clave in (
        'horas_vencimiento_pendiente', 'max_personas_reserva_web', 'max_pendientes_por_contacto', 'horas_corte_defecto',
        'pct_max_cupo_pendiente_web', 'hora_inicio_atencion', 'hora_fin_atencion', 'pct_anticipo_defecto',
        'pct_max_descuento_codigo', 'tipo_cambio_min', 'tipo_cambio_max')),
    add constraint configuracion_valor_check check (
        case
          when jsonb_typeof(valor) <> 'number' or (valor #>> '{}') !~ '^[0-9]{1,6}$' then false
          else case clave
            when 'horas_vencimiento_pendiente' then (valor #>> '{}')::integer between 1 and 168
            when 'max_personas_reserva_web' then (valor #>> '{}')::integer between 1 and 30
            when 'max_pendientes_por_contacto' then (valor #>> '{}')::integer between 1 and 20
            when 'horas_corte_defecto' then (valor #>> '{}')::integer between 0 and 168
            when 'pct_max_cupo_pendiente_web' then (valor #>> '{}')::integer between 10 and 100
            when 'hora_inicio_atencion' then (valor #>> '{}')::integer between 0 and 23
            when 'hora_fin_atencion' then (valor #>> '{}')::integer between 1 and 24
            when 'pct_anticipo_defecto' then (valor #>> '{}')::integer between 0 and 100
            when 'pct_max_descuento_codigo' then (valor #>> '{}')::integer between 0 and 100
            when 'tipo_cambio_min' then (valor #>> '{}')::integer between 1 and 50
            when 'tipo_cambio_max' then (valor #>> '{}')::integer between 1 and 50
            else false
          end
        end);
insert into ga.configuracion (clave, valor, pendiente_confirmar, descripcion) values
 ('tipo_cambio_min', '5', true, 'Tipo de cambio USD a GTQ mínimo aceptado al registrar un pago en dólares.'),
 ('tipo_cambio_max', '12', true, 'Tipo de cambio USD a GTQ máximo aceptado al registrar un pago en dólares.');

-- 1. Tours: ATV, parámetros de salidas y versión ----------------------------------------------------------------
alter table ga.tours
    add column precio_acompanante_q numeric(10,2),
    add column unidad_cupo text not null default 'personas',
    add column dias_semana smallint[],
    add column horas_salida time[],
    add column cupo_defecto integer,
    add column actualizado_en timestamptz not null default now(),
    add constraint tours_precio_acompanante_q_check check (precio_acompanante_q >= 0),
    add constraint tours_unidad_cupo_check check (unidad_cupo in ('personas', 'vehiculos')),
    add constraint tours_dias_semana_check check (dias_semana is null or (
        cardinality(dias_semana) between 1 and 7 and dias_semana <@ array[1,2,3,4,5,6,7]::smallint[])),
    add constraint tours_horas_salida_check check (horas_salida is null or (
        cardinality(horas_salida) between 1 and 12 and array_position(horas_salida, null) is null)),
    add constraint tours_cupo_defecto_check check (cupo_defecto between 1 and 1000),
    add constraint tours_acompanante_vehiculos_check check (precio_acompanante_q is null or unidad_cupo = 'vehiculos');
update ga.tours set actualizado_en = created_at;

-- Catálogo real ya cargado: unidad de cupo y tarifa de acompañante (Pacaya queda sin tarifa: pendiente con la agencia).
update ga.tours set unidad_cupo = 'vehiculos' where slug in ('pacaya-atv', 'pueblos-atv');
update ga.tours set precio_acompanante_q = 300 where slug = 'pueblos-atv';

-- 2. Reservaciones: columnas y respaldo de datos -----------------------------------------------------------------
alter table ga.reservaciones
    add column origen text not null default 'web',
    add column idioma text,
    add column precio_unitario_q numeric(10,2),
    add column precio_acompanante_q numeric(10,2),
    add column acompanantes integer not null default 0,
    add column descuento_pct numeric(5,2),
    add column confirmada_en timestamptz,
    add column cambios_fecha integer not null default 0,
    add column cortesia_motivo text,
    add column cortesia_por text,
    add column cortesia_en timestamptz,
    add column anonimizada_en timestamptz,
    add column actualizado_en timestamptz not null default now();

-- Respaldo: precio por persona y % de descuento a partir de lo ya guardado; confirmada_en = created_at.
update ga.reservaciones r set
    precio_unitario_q = round(coalesce(r.subtotal_q, r.total_q + r.descuento_q) / r.personas, 2),
    descuento_pct = case when coalesce(r.subtotal_q, r.total_q + r.descuento_q) > 0
        then least(100, round(r.descuento_q * 100 / coalesce(r.subtotal_q, r.total_q + r.descuento_q), 2)) else 0 end,
    confirmada_en = case when r.estado in ('confirmada', 'pagada') then r.created_at end,
    actualizado_en = r.created_at;

alter table ga.reservaciones
    alter column precio_unitario_q set not null,
    alter column descuento_pct set not null,
    alter column descuento_pct set default 0,
    add constraint reservaciones_origen_check check (origen in ('web', 'whatsapp', 'instagram', 'oficina', 'telefono')),
    add constraint reservaciones_idioma_check check (idioma in ('es', 'en')),
    add constraint reservaciones_precio_unitario_q_check check (precio_unitario_q >= 0),
    add constraint reservaciones_precio_acompanante_q_check check (precio_acompanante_q >= 0),
    add constraint reservaciones_acompanantes_check check (acompanantes >= 0 and acompanantes <= personas),
    add constraint reservaciones_acompanantes_precio_check check (acompanantes = 0 or precio_acompanante_q is not null),
    add constraint reservaciones_descuento_pct_check check (descuento_pct between 0 and 100),
    add constraint reservaciones_cambios_fecha_check check (cambios_fecha >= 0),
    add constraint reservaciones_cortesia_motivo_check check (cortesia_motivo is null or length(cortesia_motivo) <= 500),
    add constraint reservaciones_cortesia_check check (cortesia_en is null or (total_q = 0 and cortesia_motivo is not null));
-- El total sale de los precios guardados (las filas anteriores no se validan; las que se actualicen sí). La cortesía queda fuera.
alter table ga.reservaciones add constraint reservaciones_total_check check (
    cortesia_en is not null or (
      subtotal_q = precio_unitario_q * personas + coalesce(precio_acompanante_q, 0) * acompanantes
      and total_q = subtotal_q - descuento_q)) not valid;

create index reservaciones_creado_idx on ga.reservaciones (created_at desc, id);
create index reservaciones_pendientes_expira_idx on ga.reservaciones (expira_at) where estado = 'pendiente';
create index reservaciones_estado_confirmada_idx on ga.reservaciones (estado, confirmada_en);

-- 3. Pagos (solo se agregan filas) -------------------------------------------------------------------------------
create table ga.pagos (
    id uuid primary key default gen_random_uuid(),
    reservacion_id uuid not null references ga.reservaciones(id) on delete restrict,
    tipo text not null default 'pago',
    anula_pago_id uuid references ga.pagos(id) on delete restrict,
    metodo text not null,
    moneda text not null default 'GTQ',
    monto numeric(12,2) not null,
    tipo_cambio numeric(10,4),
    monto_q numeric(12,2) not null,
    referencia text,
    recibido_el date not null default ga.hoy_gt(),
    motivo text,
    client_ref text,
    registrado_por text not null,
    creado_en timestamptz not null default now(),
    constraint pagos_anula_pago_id_key unique (anula_pago_id),
    constraint pagos_client_ref_key unique (client_ref),
    constraint pagos_tipo_check check (tipo in ('pago', 'reembolso', 'anulacion')),
    constraint pagos_anulacion_check check ((tipo = 'anulacion') = (anula_pago_id is not null)),
    constraint pagos_metodo_check check (metodo in (
        'efectivo_q', 'efectivo_usd', 'transferencia', 'deposito', 'tarjeta_oficina', 'enlace_pago', 'desconocido')),
    constraint pagos_moneda_check check (moneda in ('GTQ', 'USD')),
    constraint pagos_metodo_moneda_check check (
        (metodo <> 'efectivo_usd' or moneda = 'USD') and (metodo <> 'efectivo_q' or moneda = 'GTQ')),
    constraint pagos_monto_check check (monto > 0 and monto_q > 0),
    constraint pagos_cambio_check check (
        (moneda = 'GTQ' and tipo_cambio is null and monto_q = monto)
        or (moneda = 'USD' and tipo_cambio > 0 and monto_q = round(monto * tipo_cambio, 2))),
    constraint pagos_referencia_check check (length(referencia) <= 100),
    constraint pagos_motivo_check check (length(motivo) <= 500 and (tipo = 'pago' or length(btrim(motivo)) > 0)),
    constraint pagos_client_ref_largo_check check (length(client_ref) between 1 and 100)
);
create index pagos_reservacion_idx on ga.pagos (reservacion_id, creado_en);
create index pagos_recibido_idx on ga.pagos (recibido_el);

-- Respaldo: reservaciones ya pagadas antes de existir el registro de pagos. El método real no se conoce: se marca
-- 'desconocido' (se excluye de los reportes de caja) para que el saldo y los reembolsos cuadren.
insert into ga.pagos (reservacion_id, tipo, metodo, moneda, monto, monto_q, referencia, recibido_el, registrado_por)
select r.id, 'pago', 'desconocido', 'GTQ', r.total_q, r.total_q, 'MIGRACION-PAGO-PREVIO',
       (r.created_at at time zone 'America/Guatemala')::date, 'migracion:20261222120000'
from ga.reservaciones r where r.estado = 'pagada' and r.total_q > 0;

-- 4. Historial de reservaciones y auditoría general --------------------------------------------------------------
create table ga.reservaciones_historial (
    id uuid primary key default gen_random_uuid(),
    reservacion_id uuid not null references ga.reservaciones(id) on delete cascade,
    actor text not null,
    accion text not null,
    cambios jsonb not null default '{}'::jsonb,
    motivo text,
    creado_en timestamptz not null default now()
);
create index reservaciones_historial_idx on ga.reservaciones_historial (reservacion_id, creado_en);

create table ga.auditoria (
    id uuid primary key default gen_random_uuid(),
    entidad text not null,
    entidad_id text,
    accion text not null,
    actor text not null,
    cambios jsonb not null default '{}'::jsonb,
    creado_en timestamptz not null default now(),
    constraint auditoria_entidad_check check (length(entidad) between 1 and 60),
    constraint auditoria_accion_check check (length(accion) between 1 and 60)
);
create index auditoria_entidad_idx on ga.auditoria (entidad, entidad_id, creado_en desc);
create index auditoria_creado_idx on ga.auditoria (creado_en desc);

-- 5. Funciones de apoyo ---------------------------------------------------------------------------------------------
-- Actor de la transacción (fijado por la API con set_config('ga.actor', ..., true)). Falla si está vacío.
create function ga.actor_requerido() returns text
language plpgsql stable set search_path = pg_catalog as $$
declare v text := nullif(btrim(coalesce(current_setting('ga.actor', true), '')), '');
begin
  if v is null then
    raise exception 'ga.actor es obligatorio: la API debe fijarlo en la transacción';
  end if;
  return v;
end $$;

-- ¿El actor de la transacción es un usuario del panel activo con rol dueño?
create function ga.actor_es_dueno() returns boolean
language sql set search_path = pg_catalog, ga as $$
  select exists (select 1 from ga.usuarios_panel u
                 where u.rol = 'dueno' and u.activo
                   and 'panel:' || u.cognito_sub = nullif(btrim(coalesce(current_setting('ga.actor', true), '')), ''))
$$;

-- Pagado neto en Q: pagos menos anulaciones y reembolsos. Volátil a propósito (debe ver filas de la misma transacción).
create function ga.pagado_neto(p_reservacion_id uuid) returns numeric
language sql set search_path = pg_catalog, ga as $$
  select coalesce(sum(case when p.tipo = 'pago' then p.monto_q else -p.monto_q end), 0)
  from ga.pagos p where p.reservacion_id = p_reservacion_id
$$;

create function ga.tocar_actualizado_en() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  new.actualizado_en := now();
  return new;
end $$;

-- 6. Reservaciones: estado, fecha de confirmación y máquina de transiciones ----------------------------------------
create function ga.controlar_estado() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
declare v_ok boolean := false; v_neto numeric;
begin
  if tg_op = 'INSERT' then
    -- Una reservación nace pendiente o confirmada; pagada solo como cortesía (total 0).
    if new.estado not in ('pendiente', 'confirmada')
       and not (new.estado = 'pagada' and new.total_q = 0 and new.cortesia_en is not null) then
      raise exception using errcode = 'GA006', message = 'GA_TRANSICION_INVALIDA',
        detail = json_build_object('de', null::text, 'a', new.estado)::text;
    end if;
    if new.estado in ('confirmada', 'pagada') and new.confirmada_en is null then
      new.confirmada_en := now();
    end if;
    return new;
  end if;

  if new.estado is not distinct from old.estado and new.total_q is not distinct from old.total_q then
    return new;
  end if;
  perform ga.actor_requerido();
  v_neto := ga.pagado_neto(old.id);

  if new.estado is distinct from old.estado then
    if old.estado = 'pendiente' then
      v_ok := new.estado in ('confirmada', 'cancelada')
           or (new.estado = 'vencida' and old.expira_at is not null and old.expira_at <= now());
    elsif old.estado = 'confirmada' then
      v_ok := new.estado = 'cancelada' or (new.estado = 'pagada' and v_neto >= new.total_q);
    elsif old.estado = 'pagada' then
      v_ok := new.estado = 'cancelada' or (new.estado = 'confirmada' and v_neto < new.total_q);
    elsif old.estado = 'cancelada' then
      v_ok := new.estado in ('pendiente', 'confirmada');
    elsif old.estado = 'vencida' then
      v_ok := new.estado in ('pendiente', 'confirmada', 'cancelada');
    end if;
    if not v_ok then
      raise exception using errcode = 'GA006', message = 'GA_TRANSICION_INVALIDA',
        detail = json_build_object('de', old.estado, 'a', new.estado)::text;
    end if;
    if new.estado = 'cancelada' and nullif(btrim(coalesce(new.motivo_cancelacion, '')), '') is null then
      raise exception using errcode = 'GA007', message = 'GA_MOTIVO_REQUERIDO';
    end if;
    if old.estado = 'cancelada' then -- reactivar: el motivo anterior ya no aplica
      new.motivo_cancelacion := null;
      new.nota_cancelacion := null;
    end if;
  end if;

  -- Confirmada o pagada se derivan de lo pagado contra el total nuevo (misma regla que recalcular_estado_pago).
  if new.estado in ('confirmada', 'pagada') then
    new.estado := case when v_neto >= new.total_q then 'pagada' else 'confirmada' end;
  end if;
  if new.estado in ('confirmada', 'pagada') and old.estado not in ('confirmada', 'pagada') then
    new.confirmada_en := now();
  elsif new.estado = 'pendiente' then
    new.confirmada_en := null;
  end if;
  return new;
end $$;

-- Cortesía: la fija solo un dueño activo y queda a su nombre (cortesia_por = actor).
create function ga.validar_cortesia() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
begin
  if new.cortesia_en is not null and (tg_op = 'INSERT' or old.cortesia_en is null) then
    new.cortesia_por := ga.actor_requerido();
    if not ga.actor_es_dueno() then
      raise exception 'Solo un dueño activo puede registrar una cortesía' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- Cambio de salida: mismo tour, destino activo y futuro; no sobre canceladas ni vencidas. Cuenta los cambios.
create function ga.validar_cambio_salida() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
declare v_dest record; v_tour_origen uuid; v_inicio_origen timestamptz;
begin
  if new.salida_id is not distinct from old.salida_id then
    return new;
  end if;
  perform ga.actor_requerido();
  if old.estado in ('cancelada', 'vencida') then
    raise exception using errcode = 'GA006', message = 'GA_TRANSICION_INVALIDA',
      detail = json_build_object('de', old.estado, 'a', old.estado)::text;
  end if;
  select s.tour_id, s.activo, ((s.fecha + s.hora) at time zone 'America/Guatemala') as inicio
    into v_dest from ga.salidas s where s.id = new.salida_id;
  select s.tour_id, ((s.fecha + s.hora) at time zone 'America/Guatemala') into v_tour_origen, v_inicio_origen
    from ga.salidas s where s.id = old.salida_id;
  if not found or v_dest.tour_id is distinct from v_tour_origen then
    raise exception 'La salida de destino debe ser del mismo tour' using errcode = '23514';
  end if;
  if not v_dest.activo then
    raise exception using errcode = 'GA003', message = 'GA_SALIDA_CERRADA';
  end if;
  if v_inicio_origen <= now() or v_dest.inicio <= now() then
    raise exception using errcode = 'GA008', message = 'GA_SALIDA_PASADA';
  end if;
  new.cambios_fecha := old.cambios_fecha + 1;
  return new;
end $$;

-- Acompañantes solo si el tour admite la tarifa (null = no la admite).
create function ga.validar_acompanantes() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
begin
  if new.acompanantes > 0 and not exists (
       select 1 from ga.salidas s join ga.tours t on t.id = s.tour_id
       where s.id = new.salida_id and t.precio_acompanante_q is not null) then
    raise exception 'El tour no admite acompañantes' using errcode = '23514';
  end if;
  return new;
end $$;

-- Historial: una fila por cambio, sin valores de datos personales (solo el nombre del campo personal que cambió).
create function ga.registrar_historial_reserva() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
declare
  v_actor text := ga.actor_requerido();
  v_cols constant text[] := array['estado', 'salida_id', 'personas', 'acompanantes', 'subtotal_q', 'descuento_q',
    'descuento_pct', 'total_q', 'precio_unitario_q', 'precio_acompanante_q', 'pct_anticipo', 'anticipo_q',
    'necesita_factura', 'expira_at', 'motivo_cancelacion', 'cortesia_en', 'cortesia_por', 'cambios_fecha',
    'anonimizada_en', 'promo_id', 'origen', 'idioma', 'confirmada_en'];
  v_pii constant text[] := array['nombre', 'email', 'telefono', 'notas', 'nota_cancelacion', 'cortesia_motivo'];
  v_cambios jsonb;
  v_personales text[];
  v_accion text;
  v_motivo text;
begin
  if tg_op = 'INSERT' then
    insert into ga.reservaciones_historial (reservacion_id, actor, accion, cambios)
    values (new.id, v_actor, 'crear', jsonb_build_object('origen', new.origen, 'estado', new.estado,
      'salida_id', new.salida_id, 'personas', new.personas, 'acompanantes', new.acompanantes, 'total_q', new.total_q));
    return null;
  end if;

  select coalesce(jsonb_object_agg(n.key, jsonb_build_object('de', o.value, 'a', n.value)), '{}'::jsonb)
    into v_cambios
    from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o on o.key = n.key
   where n.key = any (v_cols) and n.value is distinct from o.value;
  select array_agg(n.key order by n.key) into v_personales
    from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o on o.key = n.key
   where n.key = any (v_pii) and n.value is distinct from o.value;
  if v_personales is not null then
    v_cambios := v_cambios || jsonb_build_object('campos_personales', to_jsonb(v_personales));
  end if;
  if v_cambios = '{}'::jsonb then
    return null;
  end if;

  v_accion := case
    when new.anonimizada_en is distinct from old.anonimizada_en then 'anonimizar'
    when new.cortesia_en is distinct from old.cortesia_en then 'cortesia'
    when new.estado is distinct from old.estado then case
      when new.estado = 'cancelada' then 'cancelar'
      when new.estado = 'confirmada' and old.estado = 'pagada' then 'reabrir_saldo'
      when new.estado = 'confirmada' and old.estado = 'cancelada' then 'reactivar'
      when new.estado = 'confirmada' then 'confirmar'
      when new.estado = 'pagada' then 'pagar'
      when new.estado = 'vencida' then 'vencer'
      else 'reactivar' end
    when new.salida_id is distinct from old.salida_id then 'cambiar_salida'
    when new.personas is distinct from old.personas or new.acompanantes is distinct from old.acompanantes
      or new.total_q is distinct from old.total_q then 'cambiar_personas'
    else 'editar' end;
  v_motivo := case v_accion
    when 'cancelar' then new.motivo_cancelacion
    when 'cortesia' then new.cortesia_motivo end;
  insert into ga.reservaciones_historial (reservacion_id, actor, accion, cambios, motivo)
  values (new.id, v_actor, v_accion, v_cambios, v_motivo);
  return null;
end $$;

create trigger reservaciones_0_cambio_salida before update of salida_id on ga.reservaciones
    for each row execute function ga.validar_cambio_salida();
create trigger reservaciones_0_cortesia before insert or update of cortesia_en on ga.reservaciones
    for each row execute function ga.validar_cortesia();
create trigger reservaciones_0_estado before insert or update of estado, total_q on ga.reservaciones
    for each row execute function ga.controlar_estado();
create trigger reservaciones_3_acompanantes before insert or update of acompanantes, salida_id on ga.reservaciones
    for each row execute function ga.validar_acompanantes();
create trigger reservaciones_8_actualizado before update on ga.reservaciones
    for each row execute function ga.tocar_actualizado_en();
create trigger reservaciones_9_historial after insert or update on ga.reservaciones
    for each row execute function ga.registrar_historial_reserva();
create trigger tours_actualizado before update on ga.tours
    for each row execute function ga.tocar_actualizado_en();

-- 7. Pagos: validación (antes) y recálculo del estado (después) -------------------------------------------------------
create function ga.validar_pago() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
declare
  v_actor text := ga.actor_requerido();
  v_orig ga.pagos;
  v_res record;
  v_neto numeric;
begin
  new.registrado_por := v_actor;
  if new.tipo in ('reembolso', 'anulacion') and nullif(btrim(coalesce(new.motivo, '')), '') is null then
    raise exception using errcode = 'GA007', message = 'GA_MOTIVO_REQUERIDO';
  end if;

  if new.tipo = 'anulacion' then
    -- La anulación copia del pago original la reservación, el método, la moneda y los montos.
    select * into v_orig from ga.pagos p where p.id = new.anula_pago_id;
    if not found then
      raise exception 'El pago a anular no existe' using errcode = '23503';
    end if;
    if v_orig.tipo <> 'pago' then
      raise exception 'Solo se pueden anular pagos' using errcode = '23514';
    end if;
    new.reservacion_id := v_orig.reservacion_id;
    new.metodo := v_orig.metodo;
    new.moneda := v_orig.moneda;
    new.monto := v_orig.monto;
    new.tipo_cambio := v_orig.tipo_cambio;
    new.monto_q := v_orig.monto_q;
  end if;

  -- Bloquea la reservación: serializa pagos, reembolsos y anulaciones de la misma reservación.
  select r.estado, r.total_q into v_res from ga.reservaciones r where r.id = new.reservacion_id for update;
  if not found then
    raise exception 'La reservación no existe' using errcode = '23503';
  end if;
  if new.recibido_el is null then
    new.recibido_el := ga.hoy_gt();
  elsif new.recibido_el > ga.hoy_gt() or new.recibido_el < ga.hoy_gt() - 30 then
    raise exception 'La fecha de recepción debe estar entre hoy y 30 días atrás' using errcode = '23514';
  end if;
  if new.tipo <> 'anulacion' then
    -- monto_q siempre lo calcula la base (lo que mande el cliente se ignora).
    if new.moneda = 'USD' then
      if new.tipo_cambio is null or new.tipo_cambio < ga.config_int('tipo_cambio_min')
         or new.tipo_cambio > ga.config_int('tipo_cambio_max') then
        raise exception 'Tipo de cambio fuera del rango permitido' using errcode = '23514';
      end if;
      new.monto_q := round(new.monto * new.tipo_cambio, 2);
    elsif new.moneda = 'GTQ' then
      new.monto_q := new.monto;
    end if;
  end if;
  v_neto := ga.pagado_neto(new.reservacion_id);

  if new.tipo = 'anulacion' then
    if exists (select 1 from ga.pagos a where a.anula_pago_id = new.anula_pago_id) then
      raise exception using errcode = 'GA010', message = 'GA_PAGO_YA_ANULADO';
    end if;
    -- Si ya se reembolsó, anular dejaría el neto en negativo.
    if v_neto - new.monto_q < 0 then
      raise exception using errcode = 'GA009', message = 'GA_REEMBOLSO_EXCEDE',
        detail = json_build_object('pagado_neto_q', v_neto)::text;
    end if;
  elsif new.tipo = 'reembolso' then
    if new.monto_q > v_neto then
      raise exception using errcode = 'GA009', message = 'GA_REEMBOLSO_EXCEDE',
        detail = json_build_object('pagado_neto_q', v_neto)::text;
    end if;
  else
    if v_res.estado not in ('confirmada', 'pagada') then
      raise exception using errcode = 'GA006', message = 'GA_TRANSICION_INVALIDA',
        detail = json_build_object('de', v_res.estado, 'a', 'pago')::text;
    end if;
    if v_neto + new.monto_q > v_res.total_q
       and coalesce(current_setting('ga.confirmar_excedente', true), '') <> 'on' then
      raise exception using errcode = 'GA011', message = 'GA_EXCEDENTE_SIN_CONFIRMAR',
        detail = json_build_object('saldo_q', greatest(v_res.total_q - v_neto, 0))::text;
    end if;
  end if;
  return new;
end $$;

create function ga.recalcular_estado_pago() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
declare v_res record; v_neto numeric;
begin
  select r.estado, r.total_q into v_res from ga.reservaciones r where r.id = new.reservacion_id;
  v_neto := ga.pagado_neto(new.reservacion_id);
  if v_res.estado = 'confirmada' and v_neto >= v_res.total_q then
    update ga.reservaciones set estado = 'pagada' where id = new.reservacion_id;
  elsif v_res.estado = 'pagada' and v_neto < v_res.total_q then
    update ga.reservaciones set estado = 'confirmada' where id = new.reservacion_id;
  end if;
  return null;
end $$;

create trigger pagos_1_validar before insert on ga.pagos
    for each row execute function ga.validar_pago();
create trigger pagos_2_estado after insert on ga.pagos
    for each row execute function ga.recalcular_estado_pago();

create view ga.reservas_saldo as
 select r.id as reservacion_id,
    r.total_q,
    coalesce(p.neto, 0)::numeric(12,2) as pagado_neto_q,
    coalesce(p.reembolsado, 0)::numeric(12,2) as reembolsado_q,
    greatest(r.total_q - coalesce(p.neto, 0), 0)::numeric(12,2) as saldo_q,
    greatest(coalesce(p.neto, 0) - r.total_q, 0)::numeric(12,2) as excedente_q,
    case when coalesce(p.neto, 0) >= r.total_q then 'pagado'
         when coalesce(p.neto, 0) > 0 then 'parcial'
         else 'sin_pago' end as estado_pago,
    coalesce(p.neto, 0) >= coalesce(r.anticipo_q, 0) as anticipo_cubierto
   from ga.reservaciones r
   left join (
     select reservacion_id,
            sum(case when tipo = 'pago' then monto_q else -monto_q end) as neto,
            sum(monto_q) filter (where tipo = 'reembolso') as reembolsado
       from ga.pagos group by reservacion_id
   ) p on p.reservacion_id = r.id;

-- 8. Auditoría genérica de tours, salidas, promociones y usuarios ----------------------------------------------------
-- tg_argv[0] = nombre de la entidad; tg_argv[1] = columna con el identificador. Sin actor se anota 'sin_actor'
-- (scripts de operación como make-admin); la API siempre lo fija.
create function ga.auditar_entidad() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
declare
  v_actor text := coalesce(nullif(btrim(coalesce(current_setting('ga.actor', true), '')), ''), 'sin_actor');
  v_ruido constant text[] := array['actualizado_en', 'created_at', 'creado_en'];
  v_new jsonb := to_jsonb(new);
  v_old jsonb;
  v_cambios jsonb;
  v_accion text;
begin
  if v_actor = 'sin_actor' and current_user = 'ga_app' then
    raise exception 'ga.actor es obligatorio: la API debe fijarlo en la transacción';
  end if;
  -- El correo del usuario del panel es dato personal: no se guarda su valor.
  if tg_argv[0] = 'usuario_panel' then
    v_new := v_new - 'email';
  end if;
  if tg_op = 'INSERT' then
    insert into ga.auditoria (entidad, entidad_id, accion, actor, cambios)
    values (tg_argv[0], to_jsonb(new) ->> tg_argv[1], 'crear', v_actor, v_new - v_ruido);
    return null;
  end if;

  v_old := to_jsonb(old);
  if tg_argv[0] = 'usuario_panel' then
    v_old := v_old - 'email';
  end if;
  select coalesce(jsonb_object_agg(n.key, jsonb_build_object('de', o.value, 'a', n.value)), '{}'::jsonb)
    into v_cambios
    from jsonb_each(v_new) n join jsonb_each(v_old) o on o.key = n.key
   where n.key <> all (v_ruido) and n.value is distinct from o.value;
  if tg_argv[0] = 'usuario_panel' and to_jsonb(new) -> 'email' is distinct from to_jsonb(old) -> 'email' then
    v_cambios := v_cambios || jsonb_build_object('campos_personales', jsonb_build_array('email'));
  end if;
  if v_cambios = '{}'::jsonb then
    return null;
  end if;
  v_accion := case
    when (select count(*) from jsonb_object_keys(v_cambios)) = 1 and v_cambios ? 'activo' then
      case when (v_new ->> 'activo') = 'false' then 'desactivar' else 'activar' end
    else 'editar' end;
  insert into ga.auditoria (entidad, entidad_id, accion, actor, cambios)
  values (tg_argv[0], to_jsonb(new) ->> tg_argv[1], v_accion, v_actor, v_cambios);
  return null;
end $$;

create trigger tours_auditoria after insert or update on ga.tours
    for each row execute function ga.auditar_entidad('tour', 'id');
create trigger salidas_auditoria after insert or update on ga.salidas
    for each row execute function ga.auditar_entidad('salida', 'id');
create trigger promociones_auditoria after insert or update on ga.promociones
    for each row execute function ga.auditar_entidad('promocion', 'id');
create trigger usuarios_panel_auditoria after insert or update on ga.usuarios_panel
    for each row execute function ga.auditar_entidad('usuario_panel', 'cognito_sub');

-- 9. Nunca se queda el negocio sin un dueño activo -------------------------------------------------------------------
create function ga.proteger_ultimo_dueno() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
begin
  if old.rol = 'dueno' and old.activo
     and (tg_op = 'DELETE' or not new.activo or new.rol <> 'dueno') then
    -- Bloquea a los dueños activos para que dos desactivaciones simultáneas no se crucen.
    perform 1 from ga.usuarios_panel u where u.rol = 'dueno' and u.activo and u.cognito_sub <> old.cognito_sub for update;
    if not found then
      raise exception using errcode = 'GA013', message = 'GA_ULTIMO_DUENO';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger usuarios_panel_ultimo_dueno before update or delete on ga.usuarios_panel
    for each row execute function ga.proteger_ultimo_dueno();

-- 10. Clientes: lo pagado sale de pagos, las vencidas no suman, los anonimizados no aparecen -------------------------
drop view ga.clientes;
create view ga.clientes as
 select g.email, g.nombre, g.telefono, g.reservas, g.reservas_activas, g.viajeros, g.total_q, g.pagado_q,
    -- Misma regla de consentimiento que la versión anterior (una baja solo la anula un consentimiento posterior de 'panel').
    case
      when exists (select 1 from ga.consentimientos b where lower(b.email) = g.email and b.origen = 'baja') then
        exists (select 1 from ga.consentimientos c
                where lower(c.email) = g.email and c.origen = 'panel' and c.acepta
                  and c.creado_en > (select max(b.creado_en) from ga.consentimientos b
                                     where lower(b.email) = g.email and b.origen = 'baja'))
      else coalesce((select d.acepta from (
        select c.acepta, c.creado_en, 0 as fuente from ga.consentimientos c where lower(c.email) = g.email
        union all
        select r2.acepta_promos, r2.created_at, 1 from ga.reservaciones r2 where lower(r2.email) = g.email
      ) d order by d.creado_en desc, d.fuente asc, d.acepta asc limit 1), false)
    end as acepta_promos,
    g.primera_reserva, g.ultima_reserva, g.ultimo_viaje, g.tours
 from (
   select lower(r.email) as email,
    (array_agg(r.nombre order by r.created_at desc))[1] as nombre,
    (array_agg(r.telefono order by r.created_at desc))[1] as telefono,
    (count(*))::integer as reservas,
    (count(*) filter (where r.estado not in ('cancelada', 'vencida')))::integer as reservas_activas,
    (coalesce(sum(r.personas + r.acompanantes) filter (where r.estado not in ('cancelada', 'vencida')), 0::bigint))::integer as viajeros,
    coalesce(sum(r.total_q) filter (where r.estado not in ('cancelada', 'vencida')), 0::numeric) as total_q,
    coalesce(sum(p.neto), 0::numeric) as pagado_q,
    min(r.created_at) as primera_reserva,
    max(r.created_at) as ultima_reserva,
    max(s.fecha) as ultimo_viaje,
    array_agg(distinct t.nombre) as tours
   from ga.reservaciones r
     join ga.salidas s on s.id = r.salida_id
     join ga.tours t on t.id = s.tour_id
     left join (
       select reservacion_id, sum(case when tipo = 'pago' then monto_q else -monto_q end) as neto
         from ga.pagos group by reservacion_id
     ) p on p.reservacion_id = r.id
   where r.anonimizada_en is null
   group by lower(r.email)
 ) g;

-- 11. Anonimización de un cliente (security definer acotada) ----------------------------------------------------------
-- Reemplaza nombre, correo, teléfono y notas por valores neutros en todas sus reservaciones y en sus
-- consentimientos; conserva montos y fechas. Rechaza (GA014) si tiene una reservación futura activa.
-- Deja su propia fila en ga.auditoria (sin el correo).
create function ga.anonimizar_cliente(p_email text) returns integer
language plpgsql security definer set search_path = pg_catalog, ga as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_actor text := ga.actor_requerido();
  v_alias text;
  v_futuras integer;
  v_n integer;
begin
  if not ga.actor_es_dueno() then
    raise exception 'Solo un dueño activo puede anonimizar clientes' using errcode = '42501';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
    raise exception 'Correo inválido' using errcode = '22023';
  end if;
  if v_email like 'anonimo-%@anonimo.invalid' then
    return 0;
  end if;
  perform 1 from ga.reservaciones r where lower(r.email) = v_email for update;
  select count(*)::integer into v_futuras
    from ga.reservaciones r join ga.salidas s on s.id = r.salida_id
   where lower(r.email) = v_email and ga.ocupa_lugar(r.estado, r.expira_at) and s.fecha >= ga.hoy_gt();
  if v_futuras > 0 then
    raise exception using errcode = 'GA014', message = 'GA_RESERVA_FUTURA_ACTIVA',
      detail = json_build_object('reservaciones', v_futuras)::text;
  end if;

  v_alias := 'anonimo-' || gen_random_uuid()::text || '@anonimo.invalid';
  update ga.reservaciones set nombre = 'Anonimizado', email = v_alias, telefono = '00000000', notas = null,
         nota_cancelacion = case when motivo_cancelacion = 'otro' then '[anonimizado]' end,
         cortesia_motivo = case when cortesia_en is not null then '[anonimizado]' end,
         cuerpo_hash = null, anonimizada_en = now()
   where lower(email) = v_email and anonimizada_en is null;
  get diagnostics v_n = row_count;
  update ga.reservaciones_historial h set motivo = null
   where h.accion = 'cortesia' and h.motivo is not null
     and h.reservacion_id in (select r.id from ga.reservaciones r where r.email = v_alias);
  update ga.consentimientos set email = v_alias where lower(email) = v_email;
  insert into ga.auditoria (entidad, entidad_id, accion, actor, cambios)
  values ('cliente', null, 'anonimizar', v_actor, jsonb_build_object('reservaciones', v_n));
  return v_n;
end $$;

-- 12. Permisos ---------------------------------------------------------------------------------------------------------
-- La API ya no borra nada de lo administrable (baja = activo = false). Pagos, historial y auditoría: solo SELECT e INSERT.
revoke delete on ga.tours, ga.salidas, ga.promociones, ga.usuarios_panel from ga_app;
revoke insert on ga.usuarios_panel from ga_app; -- las altas son a mano (D-37)
grant select on ga.clientes to ga_app, ga_lectura;
grant select, insert on ga.pagos, ga.reservaciones_historial, ga.auditoria to ga_app;
grant select on ga.reservas_saldo to ga_app;
grant select on ga.pagos, ga.reservaciones_historial, ga.auditoria, ga.reservas_saldo to ga_lectura;

revoke execute on function
  ga.actor_requerido(), ga.actor_es_dueno(), ga.validar_cortesia(), ga.pagado_neto(uuid), ga.tocar_actualizado_en(), ga.controlar_estado(),
  ga.validar_cambio_salida(), ga.validar_acompanantes(), ga.registrar_historial_reserva(), ga.validar_pago(),
  ga.recalcular_estado_pago(), ga.auditar_entidad(), ga.proteger_ultimo_dueno(), ga.anonimizar_cliente(text)
  from public;
grant execute on function ga.actor_requerido(), ga.actor_es_dueno(), ga.pagado_neto(uuid) to ga_app, ga_lectura;
grant execute on function ga.anonimizar_cliente(text) to ga_app;

reset role;

-- migrate:down
set role ga_owner;

-- Esta migración no se revierte en producción sin respaldo: pierde pagos, historial, auditoría y datos del panel.
do $$
begin
  if exists (select 1 from ga.pagos where registrado_por <> 'migracion:20261222120000')
     or exists (select 1 from ga.reservaciones_historial)
     or exists (select 1 from ga.auditoria where actor not in ('sistema:catalogo-tours', 'sistema:seed-local')
                                              and actor not like 'migracion:%')
     or exists (select 1 from ga.reservaciones
                where origen <> 'web' or acompanantes > 0 or cortesia_en is not null or anonimizada_en is not null
                   or cambios_fecha > 0 or idioma is not null)
     or exists (select 1 from ga.tours
                where case when slug in ('pacaya-atv', 'pueblos-atv')
                        then unidad_cupo <> 'vehiculos'
                             or precio_acompanante_q is distinct from (case when slug = 'pueblos-atv' then 300 end)
                        else unidad_cupo <> 'personas' or precio_acompanante_q is not null end) then
    raise exception 'down destructivo: respaldar antes (hay pagos, historial, auditoría, reservaciones del panel o tarifas ATV propias)';
  end if;
end $$;

drop view ga.clientes;
create view ga.clientes as
 select g.email, g.nombre, g.telefono, g.reservas, g.reservas_activas, g.viajeros, g.total_q, g.pagado_q,
    case
      when exists (select 1 from ga.consentimientos b where lower(b.email) = g.email and b.origen = 'baja') then
        exists (select 1 from ga.consentimientos c
                where lower(c.email) = g.email and c.origen = 'panel' and c.acepta
                  and c.creado_en > (select max(b.creado_en) from ga.consentimientos b
                                     where lower(b.email) = g.email and b.origen = 'baja'))
      else coalesce((select d.acepta from (
        select c.acepta, c.creado_en, 0 as fuente from ga.consentimientos c where lower(c.email) = g.email
        union all
        select r2.acepta_promos, r2.created_at, 1 from ga.reservaciones r2 where lower(r2.email) = g.email
      ) d order by d.creado_en desc, d.fuente asc, d.acepta asc limit 1), false)
    end as acepta_promos,
    g.primera_reserva, g.ultima_reserva, g.ultimo_viaje, g.tours
 from (
   select lower(r.email) as email,
    (array_agg(r.nombre order by r.created_at desc))[1] as nombre,
    (array_agg(r.telefono order by r.created_at desc))[1] as telefono,
    (count(*))::integer as reservas,
    (count(*) filter (where r.estado not in ('cancelada', 'vencida')))::integer as reservas_activas,
    (coalesce(sum(r.personas) filter (where r.estado not in ('cancelada', 'vencida')), 0::bigint))::integer as viajeros,
    coalesce(sum(r.total_q) filter (where r.estado not in ('cancelada', 'vencida')), 0::numeric) as total_q,
    coalesce(sum(r.total_q) filter (where r.estado = 'pagada'), 0::numeric) as pagado_q,
    min(r.created_at) as primera_reserva,
    max(r.created_at) as ultima_reserva,
    max(s.fecha) as ultimo_viaje,
    array_agg(distinct t.nombre) as tours
   from ga.reservaciones r
     join ga.salidas s on s.id = r.salida_id
     join ga.tours t on t.id = s.tour_id
   group by lower(r.email)
 ) g;
grant select on ga.clientes to ga_app, ga_lectura;

drop function ga.anonimizar_cliente(text);

drop trigger usuarios_panel_ultimo_dueno on ga.usuarios_panel;
drop function ga.proteger_ultimo_dueno();
drop trigger usuarios_panel_auditoria on ga.usuarios_panel;
drop trigger promociones_auditoria on ga.promociones;
drop trigger salidas_auditoria on ga.salidas;
drop trigger tours_auditoria on ga.tours;
drop function ga.auditar_entidad();

drop view ga.reservas_saldo;
drop trigger pagos_2_estado on ga.pagos;
drop trigger pagos_1_validar on ga.pagos;
drop function ga.recalcular_estado_pago();
drop function ga.validar_pago();

drop trigger tours_actualizado on ga.tours;
drop trigger reservaciones_9_historial on ga.reservaciones;
drop trigger reservaciones_8_actualizado on ga.reservaciones;
drop trigger reservaciones_3_acompanantes on ga.reservaciones;
drop trigger reservaciones_0_estado on ga.reservaciones;
drop trigger reservaciones_0_cortesia on ga.reservaciones;
drop function ga.validar_cortesia();
drop trigger reservaciones_0_cambio_salida on ga.reservaciones;
drop function ga.registrar_historial_reserva();
drop function ga.validar_acompanantes();
drop function ga.validar_cambio_salida();
drop function ga.controlar_estado();
drop function ga.tocar_actualizado_en();

drop table ga.auditoria;
drop table ga.reservaciones_historial;
drop table ga.pagos;
drop function ga.pagado_neto(uuid);
drop function ga.actor_es_dueno();
drop function ga.actor_requerido();

drop index ga.reservaciones_estado_confirmada_idx;
drop index ga.reservaciones_pendientes_expira_idx;
drop index ga.reservaciones_creado_idx;
alter table ga.reservaciones
    drop constraint reservaciones_total_check,
    drop constraint reservaciones_cortesia_check,
    drop constraint reservaciones_cortesia_motivo_check,
    drop constraint reservaciones_cambios_fecha_check,
    drop constraint reservaciones_descuento_pct_check,
    drop constraint reservaciones_acompanantes_precio_check,
    drop constraint reservaciones_acompanantes_check,
    drop constraint reservaciones_precio_acompanante_q_check,
    drop constraint reservaciones_precio_unitario_q_check,
    drop constraint reservaciones_idioma_check,
    drop constraint reservaciones_origen_check,
    drop column actualizado_en,
    drop column anonimizada_en,
    drop column cortesia_en,
    drop column cortesia_por,
    drop column cortesia_motivo,
    drop column cambios_fecha,
    drop column confirmada_en,
    drop column descuento_pct,
    drop column acompanantes,
    drop column precio_acompanante_q,
    drop column precio_unitario_q,
    drop column idioma,
    drop column origen;

alter table ga.tours
    drop constraint tours_acompanante_vehiculos_check,
    drop constraint tours_cupo_defecto_check,
    drop constraint tours_horas_salida_check,
    drop constraint tours_dias_semana_check,
    drop constraint tours_unidad_cupo_check,
    drop constraint tours_precio_acompanante_q_check,
    drop column actualizado_en,
    drop column cupo_defecto,
    drop column horas_salida,
    drop column dias_semana,
    drop column unidad_cupo,
    drop column precio_acompanante_q;

grant delete on ga.tours, ga.salidas, ga.promociones, ga.usuarios_panel to ga_app;
grant insert on ga.usuarios_panel to ga_app;

select set_config('ga.actor', 'migracion:20261222120000:down', true);
delete from ga.configuracion where clave in ('tipo_cambio_min', 'tipo_cambio_max');
alter table ga.configuracion drop constraint configuracion_clave_check, drop constraint configuracion_valor_check;
alter table ga.configuracion
    add constraint configuracion_clave_check check (clave in (
        'horas_vencimiento_pendiente', 'max_personas_reserva_web', 'max_pendientes_por_contacto', 'horas_corte_defecto',
        'pct_max_cupo_pendiente_web', 'hora_inicio_atencion', 'hora_fin_atencion', 'pct_anticipo_defecto',
        'pct_max_descuento_codigo')),
    add constraint configuracion_valor_check check (
        case
          when jsonb_typeof(valor) <> 'number' or (valor #>> '{}') !~ '^[0-9]{1,6}$' then false
          else case clave
            when 'horas_vencimiento_pendiente' then (valor #>> '{}')::integer between 1 and 168
            when 'max_personas_reserva_web' then (valor #>> '{}')::integer between 1 and 30
            when 'max_pendientes_por_contacto' then (valor #>> '{}')::integer between 1 and 20
            when 'horas_corte_defecto' then (valor #>> '{}')::integer between 0 and 168
            when 'pct_max_cupo_pendiente_web' then (valor #>> '{}')::integer between 10 and 100
            when 'hora_inicio_atencion' then (valor #>> '{}')::integer between 0 and 23
            when 'hora_fin_atencion' then (valor #>> '{}')::integer between 1 and 24
            when 'pct_anticipo_defecto' then (valor #>> '{}')::integer between 0 and 100
            when 'pct_max_descuento_codigo' then (valor #>> '{}')::integer between 0 and 100
            else false
          end
        end);

reset role;
