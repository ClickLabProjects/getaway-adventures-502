-- migrate:up
-- Ronda 2 de la agencia: parámetros por tour, vencimiento con pausa nocturna, salidas múltiples por día,
-- casilla de factura, anticipo, motivo de cancelación y tope de descuento de códigos. Nada es security definer.
set role ga_owner;

-- 1. Configuración: claves nuevas y valores decididos ---------------------------------------------------------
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

insert into ga.configuracion (clave, valor, pendiente_confirmar, descripcion) values
 ('hora_inicio_atencion', '8', true, 'Hora (Guatemala, 0-23) en que empieza la atención; el plazo de una pendiente no corre fuera del horario.'),
 ('hora_fin_atencion', '20', true, 'Hora (Guatemala, 1-24) en que termina la atención; si es menor o igual al inicio, el plazo corre sin pausa.'),
 ('pct_anticipo_defecto', '25', true, 'Porcentaje de anticipo por defecto (si el tour no define el suyo). 0 = sin anticipo.'),
 ('pct_max_descuento_codigo', '50', false, 'Descuento máximo (%) permitido en un código de promoción.');

select set_config('ga.actor', 'migracion:20261221120000', true);
update ga.configuracion set valor = '3', pendiente_confirmar = false
where clave = 'horas_vencimiento_pendiente' and valor = '24';
update ga.configuracion set valor = '4', pendiente_confirmar = false
where clave = 'max_personas_reserva_web' and valor = '10';

-- 2. Parámetros por tour (null = usa la clave global) --------------------------------------------------------
alter table ga.tours
    add column max_personas_web integer,
    add column pct_anticipo numeric(5,2),
    add column cierre_hora_dia_anterior time,
    add constraint tours_max_personas_web_check check (max_personas_web between 1 and 30),
    add constraint tours_pct_anticipo_check check (pct_anticipo between 0 and 100);

-- 3. Salidas múltiples por día --------------------------------------------------------------------------------
-- La hora efectiva siempre queda guardada: la del tour (o 00:00) si no se indica.
alter table ga.salidas add column hora time;
create function ga.fijar_hora_salida() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
begin
  new.hora := coalesce(new.hora, (select t.hora_salida from ga.tours t where t.id = new.tour_id), time '00:00');
  return new;
end $$;
create trigger salidas_hora before insert or update of hora, tour_id on ga.salidas
    for each row execute function ga.fijar_hora_salida();
update ga.salidas s set hora = coalesce(t.hora_salida, time '00:00') from ga.tours t where t.id = s.tour_id;
alter table ga.salidas alter column hora set not null;
alter table ga.salidas drop constraint salidas_tour_id_fecha_key;
create unique index salidas_tour_fecha_hora_key on ga.salidas (tour_id, fecha, hora);

-- 4. Cierre de reserva ----------------------------------------------------------------------------------------
create or replace function ga.cierre_reserva(p_salida_id uuid) returns timestamptz
language sql stable set search_path = pg_catalog, ga as $$
  select case
    when t.cierre_hora_dia_anterior is not null
      then ((s.fecha - 1) + t.cierre_hora_dia_anterior) at time zone 'America/Guatemala'
    else ((s.fecha + s.hora) at time zone 'America/Guatemala')
         - make_interval(hours => coalesce(t.horas_corte, ga.config_int('horas_corte_defecto')))
  end
  from ga.salidas s join ga.tours t on t.id = s.tour_id
  where s.id = p_salida_id
$$;

-- 5. Vencimiento con pausa nocturna -------------------------------------------------------------------------
-- Suma `horas_vencimiento_pendiente` contando solo el tiempo dentro de [inicio, fin) hora de Guatemala.
-- Si inicio >= fin no hay pausa. El resultado nunca pasa del inicio de la salida (si se indica).
create function ga.calcular_expira(p_desde timestamptz, p_salida_id uuid) returns timestamptz
language plpgsql stable set search_path = pg_catalog, ga as $$
declare
  v_horas integer := ga.config_int('horas_vencimiento_pendiente');
  v_ini integer := ga.config_int('hora_inicio_atencion');
  v_fin integer := ga.config_int('hora_fin_atencion');
  v_t timestamp;
  v_resta interval := make_interval(hours => v_horas);
  v_ws timestamp;
  v_we timestamp;
  v_cabe interval;
  v_res timestamptz;
  v_inicio_salida timestamptz;
  i integer := 0;
begin
  if v_ini >= v_fin then
    v_res := p_desde + v_resta;
  else
    v_t := p_desde at time zone 'America/Guatemala';
    loop
      i := i + 1;
      if i > 1000 then -- tope de seguridad: sin pausa
        v_res := p_desde + make_interval(hours => v_horas);
        exit;
      end if;
      v_ws := v_t::date + make_interval(hours => v_ini);
      v_we := v_t::date + make_interval(hours => v_fin);
      if v_t < v_ws then
        v_t := v_ws;
      end if;
      if v_t >= v_we then
        v_t := (v_t::date + 1) + make_interval(hours => v_ini);
        continue;
      end if;
      v_cabe := v_we - v_t;
      if v_resta <= v_cabe then
        v_res := (v_t + v_resta) at time zone 'America/Guatemala';
        exit;
      end if;
      v_resta := v_resta - v_cabe;
      v_t := (v_t::date + 1) + make_interval(hours => v_ini);
    end loop;
  end if;

  select (s.fecha + s.hora) at time zone 'America/Guatemala' into v_inicio_salida
  from ga.salidas s where s.id = p_salida_id;
  if v_inicio_salida is not null then
    v_res := least(v_res, v_inicio_salida);
  end if;
  return v_res;
end $$;

-- El plazo lo calcula siempre la base (no el cliente) al crear una pendiente o al volver a pendiente; solo
-- `set local ga.permitir_plazo_manual = 'on'` (personal del panel) permite fijarlo a mano. En cualquier caso
-- expira_at no puede pasar del inicio de la salida ni de now() + 168 h.
create or replace function ga.fijar_expiracion() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
declare v_inicio timestamptz;
begin
  if new.estado = 'pendiente' then
    if tg_op = 'INSERT' or old.estado <> 'pendiente' or new.salida_id is distinct from old.salida_id then
      if new.expira_at is null or coalesce(current_setting('ga.permitir_plazo_manual', true), '') <> 'on' then
        new.expira_at := ga.calcular_expira(now(), new.salida_id);
      end if;
    end if;
    if new.expira_at is null then
      raise exception 'Una reservación pendiente necesita expira_at';
    end if;
    if new.expira_at > now() + interval '168 hours' then
      raise exception 'expira_at no puede pasar de 168 horas desde ahora';
    end if;
    select (s.fecha + s.hora) at time zone 'America/Guatemala' into v_inicio from ga.salidas s where s.id = new.salida_id;
    if v_inicio is not null and new.expira_at > v_inicio then
      raise exception 'expira_at no puede pasar del inicio de la salida';
    end if;
  end if;
  return new;
end $$;
drop trigger reservaciones_1_expiracion on ga.reservaciones;
create trigger reservaciones_1_expiracion before insert or update of estado, expira_at, salida_id on ga.reservaciones
    for each row execute function ga.fijar_expiracion();

-- 6. Reservaciones --------------------------------------------------------------------------------------------
-- Las canceladas existentes no tienen motivo: se marcan 'otro' con una nota para cumplir el CHECK.
alter table ga.reservaciones
    add column necesita_factura boolean not null default false,
    add column pct_anticipo numeric(5,2),
    add column anticipo_q numeric(10,2),
    add column motivo_cancelacion text,
    add column nota_cancelacion text;
update ga.reservaciones set motivo_cancelacion = 'otro',
    nota_cancelacion = '[migracion 20261221120000] Cancelada antes de registrar motivos'
where estado = 'cancelada';
alter table ga.reservaciones
    add constraint reservaciones_pct_anticipo_check check (pct_anticipo between 0 and 100),
    add constraint reservaciones_anticipo_q_check check (anticipo_q >= 0 and anticipo_q <= total_q),
    add constraint reservaciones_anticipo_par_check check ((pct_anticipo is null) = (anticipo_q is null)),
    add constraint reservaciones_motivo_cancelacion_check check (motivo_cancelacion in (
        'cliente_pidio', 'no_pago', 'clima_volcan', 'agencia_cancelo', 'duplicada', 'falsa', 'otro')),
    add constraint reservaciones_nota_cancelacion_check check (length(nota_cancelacion) <= 500),
    add constraint reservaciones_cancelada_motivo_check check (estado <> 'cancelada' or motivo_cancelacion is not null),
    add constraint reservaciones_motivo_otro_check check (motivo_cancelacion is distinct from 'otro' or nota_cancelacion is not null);

-- 7. Tope de descuento de códigos --------------------------------------------------------------------------------
create function ga.validar_tope_descuento() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
declare v_tope integer := ga.config_int('pct_max_descuento_codigo');
begin
  if new.activo and new.descuento_pct > v_tope then
    raise exception using errcode = 'GA005', message = 'GA_DESCUENTO_EXCEDE_TOPE',
      detail = json_build_object('max', v_tope)::text;
  end if;
  return new;
end $$;
-- Promos activas que ya superan el tope: se desactivan (no se falla) y el dueño decide.
do $$
declare v_n integer;
begin
  update ga.promociones set activo = false
  where activo and descuento_pct > ga.config_int('pct_max_descuento_codigo');
  get diagnostics v_n = row_count;
  if v_n > 0 then
    raise notice 'migracion 20261221120000: % promo(s) activa(s) superaban el tope de descuento y se desactivaron', v_n;
  end if;
end $$;
create trigger promociones_tope_descuento before insert or update on ga.promociones
    for each row execute function ga.validar_tope_descuento();

-- 8. Permisos ---------------------------------------------------------------------------------------------------
-- Los grants por tabla de ga.tours/salidas/reservaciones cubren las columnas nuevas.
revoke execute on function ga.calcular_expira(timestamptz, uuid), ga.validar_tope_descuento() from public;
grant execute on function ga.calcular_expira(timestamptz, uuid) to ga_app, ga_lectura;

reset role;

-- migrate:down
set role ga_owner;

do $$
begin
  if exists (select 1 from ga.reservaciones
             where necesita_factura or pct_anticipo is not null or anticipo_q is not null
                or ((motivo_cancelacion is not null or nota_cancelacion is not null)
                    and (motivo_cancelacion, nota_cancelacion) is distinct from
                        ('otro', '[migracion 20261221120000] Cancelada antes de registrar motivos')))
     or exists (select 1 from ga.tours
                where max_personas_web is not null or pct_anticipo is not null or cierre_hora_dia_anterior is not null)
     or exists (select 1 from ga.salidas s join ga.tours t on t.id = s.tour_id
                where s.hora is distinct from coalesce(t.hora_salida, time '00:00')) then
    raise exception 'down destructivo: respaldar antes (hay datos de anticipo, factura, cancelación, horas de salida propias o parámetros por tour)';
  end if;
  if exists (select 1 from ga.salidas group by tour_id, fecha having count(*) > 1) then
    raise exception 'down imposible: hay varias salidas el mismo día para un tour (tour_id, fecha duplicados); unifícalas antes';
  end if;
end $$;

drop trigger promociones_tope_descuento on ga.promociones;
drop function ga.validar_tope_descuento();

alter table ga.reservaciones
    drop constraint reservaciones_motivo_otro_check,
    drop constraint reservaciones_cancelada_motivo_check,
    drop constraint reservaciones_nota_cancelacion_check,
    drop constraint reservaciones_motivo_cancelacion_check,
    drop constraint reservaciones_anticipo_q_check,
    drop constraint reservaciones_pct_anticipo_check,
    drop column nota_cancelacion,
    drop column motivo_cancelacion,
    drop column anticipo_q,
    drop column pct_anticipo,
    drop column necesita_factura;

create or replace function ga.fijar_expiracion() returns trigger
language plpgsql set search_path = pg_catalog, ga as $$
begin
  if new.estado = 'pendiente' then
    if new.expira_at is null or (tg_op = 'UPDATE' and old.estado <> 'pendiente' and new.expira_at is not distinct from old.expira_at) then
      new.expira_at := now() + make_interval(hours => ga.config_int('horas_vencimiento_pendiente'));
    end if;
    if new.expira_at is null then
      raise exception 'Una reservación pendiente necesita expira_at';
    end if;
  end if;
  return new;
end $$;
drop trigger reservaciones_1_expiracion on ga.reservaciones;
create trigger reservaciones_1_expiracion before insert or update of estado on ga.reservaciones
    for each row execute function ga.fijar_expiracion();
drop function ga.calcular_expira(timestamptz, uuid);

create or replace function ga.cierre_reserva(p_salida_id uuid) returns timestamptz
language sql stable as $$
  select ((s.fecha + coalesce(t.hora_salida, time '00:00')) at time zone 'America/Guatemala')
         - make_interval(hours => coalesce(t.horas_corte, ga.config_int('horas_corte_defecto')))
  from ga.salidas s join ga.tours t on t.id = s.tour_id
  where s.id = p_salida_id
$$;

drop index ga.salidas_tour_fecha_hora_key;
alter table ga.salidas add constraint salidas_tour_id_fecha_key unique (tour_id, fecha);
drop trigger salidas_hora on ga.salidas;
drop function ga.fijar_hora_salida();
alter table ga.salidas drop column hora;

alter table ga.tours
    drop constraint tours_pct_anticipo_check,
    drop constraint tours_max_personas_web_check,
    drop column cierre_hora_dia_anterior,
    drop column pct_anticipo,
    drop column max_personas_web;

-- Valores anteriores y claves nuevas. El historial NO se borra (queda constancia de la migración y su reversa).
select set_config('ga.actor', 'migracion:20261221120000:down', true);
delete from ga.configuracion where clave in
    ('hora_inicio_atencion', 'hora_fin_atencion', 'pct_anticipo_defecto', 'pct_max_descuento_codigo');
update ga.configuracion set valor = '24', pendiente_confirmar = true
where clave = 'horas_vencimiento_pendiente' and valor = '3';
update ga.configuracion set valor = '10', pendiente_confirmar = true
where clave = 'max_personas_reserva_web' and valor = '4';
alter table ga.configuracion drop constraint configuracion_clave_check, drop constraint configuracion_valor_check;
alter table ga.configuracion
    add constraint configuracion_clave_check check (clave in (
        'horas_vencimiento_pendiente', 'max_personas_reserva_web', 'max_pendientes_por_contacto', 'horas_corte_defecto', 'pct_max_cupo_pendiente_web')),
    add constraint configuracion_valor_check check (
        case
          when jsonb_typeof(valor) <> 'number' or (valor #>> '{}') !~ '^[0-9]{1,6}$' then false
          else case clave
            when 'horas_vencimiento_pendiente' then (valor #>> '{}')::integer between 1 and 168
            when 'max_personas_reserva_web' then (valor #>> '{}')::integer between 1 and 30
            when 'max_pendientes_por_contacto' then (valor #>> '{}')::integer between 1 and 20
            when 'horas_corte_defecto' then (valor #>> '{}')::integer between 0 and 168
            when 'pct_max_cupo_pendiente_web' then (valor #>> '{}')::integer between 10 and 100
            else false
          end
        end);

reset role;
