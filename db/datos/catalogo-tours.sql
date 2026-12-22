-- Catálogo real de tours (datos de la agencia, docs/producto/tours.md) y generación de salidas.
--
-- QUIÉN: una persona con el rol dueño/migrador (ga_migrator con SET ROLE ga_owner, o el superusuario local).
--        NUNCA la API (ga_app). No lo corre ningún proceso automático.
-- CÓMO:  psql "$URL_MIGRADOR" -v ON_ERROR_STOP=1 -v dias=90 -f db/datos/catalogo-tours.sql
--        (sin -v dias se generan 90 días; las salidas empiezan mañana, hora de Guatemala).
-- RE-EJECUTABLE: todo en una transacción; las salidas existentes no se duplican (on conflict do nothing) y el
--        cupo de las salidas futuras solo sube, nunca baja. Por defecto los tours existentes NO se tocan (así
--        volver a correrlo para generar más salidas no pisa lo editado en el panel). Para aplicar el contenido
--        completo de los 7 tours (carga corregida a propósito, seed local) agrega -v actualizar_tours=1; eso sí
--        pisa nombre, textos, imágenes, precio, horas y orden, pero no `activo`.
-- Sin datos personales. El seed local (db/seed/local.sql) lo reutiliza.

\if :{?dias}
\else
  \set dias 90
\endif

begin;
-- Actor de auditoría de este script (los triggers de ga.auditoria lo leen).
select set_config('ga.actor', 'sistema:catalogo-tours', true);

-- 1. Tours --------------------------------------------------------------------------------------------------
-- Los datos van primero a una tabla temporal. Por defecto solo se crean los tours que faltan (no se pisa lo que
-- la agencia haya editado en el panel); con -v actualizar_tours=1 se aplica el upsert completo.
create temp table _tours (like ga.tours including defaults) on commit drop;
insert into _tours
  (slug, nombre, destino, descripcion, precio_q, duracion, horario, incluye, imagen_url, galeria, orden)
values
 ('acatenango', 'Acatenango Overnight', 'Volcán Acatenango',
  'Caminata al Volcán Acatenango y noche en nuestro base camp con vista directa al Volcán de Fuego en erupción. Amanecer sobre las nubes.',
  650, '2 días / 1 noche', 'Salida 8:00 am desde Antigua · regreso 12:30 pm del día siguiente',
  array['Transporte ida y vuelta','Guía profesional','Base camp (cabaña / domo)','Comidas y bebidas calientes','Equipo de campamento'],
  '/getaway-adventures-imagenes/volcan/volcan_34_DX-t9hfl4nh.jpg',
  array['/getaway-adventures-imagenes/volcan/volcan_67_DRJ9C_GjgQo.jpg',
        '/getaway-adventures-imagenes/paisajes/paisajes_65_DRM1JBNjqzo.jpg',
        '/getaway-adventures-imagenes/campamento_y_oficina/campamento_y_oficina_37_DXhqCPPgtGX.jpg',
        '/getaway-adventures-imagenes/volcan/volcan_50_DVIFpsSDRVK.jpg',
        '/getaway-adventures-imagenes/paisajes/paisajes_79_DJB_iXRuJ2F.jpg'], 1),

 ('acatenango-4x4', 'Offroad Acatenango 4x4', 'Volcán Acatenango',
  'Ruta exclusiva en 4x4 hasta el campamento, sin caminata difícil. Acampa sobre las nubes con vistas al atardecer y al Volcán de Fuego. Grupo pequeño y atención personalizada, perfecto para todos los niveles.',
  2250, '2 días / 1 noche', 'Salida 7:00 am desde Antigua · lunes a jueves',
  array['Transporte ida y vuelta en 4x4','Guía profesional','3 comidas y bebidas calientes','Equipo de campamento (colchón, saco de dormir, cabaña / domo)','Gorra, chaqueta y guantes'],
  '/getaway-adventures-imagenes/vehiculos/vehiculos_31_DZ5rMf1mOYL.jpg',
  array['/getaway-adventures-imagenes/promocionales/promocionales_01_DExX2BTuNQL.jpg',
        '/getaway-adventures-imagenes/volcan/volcan_11_Dcr6IjeCMTQ.jpg',
        '/getaway-adventures-imagenes/campamento_y_oficina/campamento_y_oficina_04_DemhCLBFnut.jpg'], 2),

 ('atitlan', 'Tour Lago de Atitlán', 'Sololá',
  'San Juan La Laguna (chocolate o abejas meliponas, cooperativa de mujeres textileras, calle de sombrillas), San Pedro La Laguna y Santiago Atitlán con su iglesia, galería de arte, cofradía y mirador.',
  450, '1 día', 'Salida 5:30 am desde Antigua · desayuno en Panajachel 7:00 am',
  array['Desayuno','Guía','Traslados','Lancha'],
  '/getaway-adventures-imagenes/paisajes/paisajes_66_DRMrKy7jrNf.jpg',
  array['/getaway-adventures-imagenes/promocionales/promocionales_23_Da_MWXvCjMi.jpg',
        '/getaway-adventures-imagenes/paisajes/paisajes_05_DeiBchGGAVZ.jpg'], 3),

 ('pacaya-atv', 'Pacaya ATV', 'San Vicente Pacaya',
  'Recorre en cuatrimoto los caminos del Volcán de Pacaya entre potreros y bosque, con vistas al volcán. 3 horas de ruta y tiempo para almorzar.',
  850, '1 día (≈ 6 h)', 'Salida 7:00 am desde Antigua (La Parada o Condesa) · regreso 1:00 pm',
  array['Transporte ida y vuelta','Guía','Cuatrimoto','Almuerzo','Copiloto paga extra'],
  '/getaway-adventures-imagenes/promocionales/promocionales_25_DalxgprGLqW.jpg',
  array['/getaway-adventures-imagenes/promocionales/promocionales_25_DalxgprGLqW.jpg'], 4),

 ('pueblos-atv', 'Tour de Pueblos en ATV', 'Antigua Guatemala',
  'Explora 5 pueblos mágicos alrededor de Antigua en cuatrimoto: casa del chocolate y del vino en San Juan del Obispo, casa del jade, finca de macadamia y mercado de textiles en San Antonio Aguas Calientes.',
  600, '≈ 3 horas', 'Salidas a las 10:00 am y a las 2:00 pm desde la agencia en Antigua',
  array['Guía','Cuatrimoto (copiloto paga 50%)','Casco','Entradas'],
  '/getaway-adventures-imagenes/promocionales/promocionales_80_DI9Dq9PuB3G.jpg',
  array['/getaway-adventures-imagenes/promocionales/promocionales_24_Da_MDtqioyw.jpg',
        '/getaway-adventures-imagenes/promocionales/promocionales_80_DI9Dq9PuB3G.jpg'], 5),

 ('rapel-cascada', 'Rapel en Cascada', 'Cerca de Antigua',
  'Desciende en rapel por una cascada dentro de una finca. Incluye charla de seguridad, caminata corta por el bosque y parada para fotos.',
  650, 'Medio día', 'Salida 7:00 am desde Antigua · llegada a la finca 8:15 am',
  array['Transporte','Guía e instructor','Equipo de rapel y casco','Charla de seguridad'],
  '/getaway-adventures-imagenes/promocionales/promocionales_26_DalwxBUmA-p.jpg',
  array['/getaway-adventures-imagenes/promocionales/promocionales_26_DalwxBUmA-p.jpg'], 6),

 ('semuc-champey', 'Semuc Champey', 'Alta Verapaz',
  'Pozas turquesa sobre un puente natural de piedra caliza, cuevas con velas y tubing en el río Cahabón.',
  1450, '3 días / 2 noches', 'Salida 8:00 am desde Antigua',
  array['Transporte','Hospedaje','Guía','Tour de cuevas'],
  '/getaway-adventures-imagenes/semuc/semuc-champey.jpg',
  array['/getaway-adventures-imagenes/semuc/semuc-champey.jpg'], 7)
;

-- 2. Reglas por tour y salidas ----------------------------------------------------------------------------
-- Una fila por (tour, hora de salida). dias = días ISO de la semana (1 = lunes ... 7 = domingo).
create temp table _cat (
  slug text not null, hora time not null, cupo integer not null, dias int[] not null,
  hora_tour time not null, cierre time
) on commit drop;
insert into _cat (slug, hora, cupo, dias, hora_tour, cierre) values
  ('acatenango',     '08:00', 40, '{1,2,3,4,5,6,7}', '08:00', '19:00'),
  ('acatenango-4x4', '07:00', 30, '{1,2,3,4}',       '07:00', '15:00'),
  ('atitlan',        '05:30', 12, '{1,2,3,4,5,6,7}', '05:30', '19:00'),
  ('pacaya-atv',     '07:00', 12, '{1,2,3,4,5,6,7}', '07:00', '19:00'),
  ('pueblos-atv',    '10:00', 12, '{1,2,3,4,5,6,7}', '10:00', '19:00'),
  ('pueblos-atv',    '14:00', 12, '{1,2,3,4,5,6,7}', '10:00', '19:00'),
  ('rapel-cascada',  '07:00', 12, '{1,2,3,4,5,6,7}', '07:00', null),
  ('semuc-champey',  '08:00', 12, '{1,2,3,4,5,6,7}', '08:00', null);

-- Hora, cierre y horario en inglés (ronda 2); horas_corte, max_personas_web y pct_anticipo quedan null (globales).
update _tours t set hora_salida = c.hora_tour, cierre_hora_dia_anterior = c.cierre
  from (select distinct slug, hora_tour, cierre from _cat) c
 where t.slug = c.slug;
-- Panel Fase 1: cupo por defecto (el mayor de sus salidas), días de la semana solo si no son todos y horas solo si
-- hay más de una. ATV: el cupo se cuenta en vehículos; Pueblos admite acompañante a Q300 (Pacaya: pendiente con la agencia).
update _tours t set cupo_defecto = c.cupo_max,
    dias_semana = case when c.dias_distintos then c.dias_primero::int[]::smallint[] end,
    horas_salida = case when c.n_horas > 1 then c.horas end
  from (select slug, max(cupo) as cupo_max, count(*) as n_horas, array_agg(hora order by hora) as horas,
               bool_or(cardinality(dias) < 7) as dias_distintos, (array_agg(dias::text))[1] as dias_primero
          from _cat group by slug) c
 where t.slug = c.slug;
update _tours set unidad_cupo = 'vehiculos' where slug in ('pacaya-atv', 'pueblos-atv');
update _tours set precio_acompanante_q = 300 where slug = 'pueblos-atv';
update _tours set horario_en = 'Departs 7:00 am from Antigua, Monday to Thursday' where slug = 'acatenango-4x4';
update _tours set horario_en = 'Two departures: 10:00 am and 2:00 pm from the agency in Antigua' where slug = 'pueblos-atv';

-- Por defecto: crea los que faltan y no toca los existentes.
insert into ga.tours
  (slug, nombre, destino, descripcion, precio_q, duracion, horario, incluye, imagen_url, galeria, orden,
   hora_salida, cierre_hora_dia_anterior, horario_en, unidad_cupo, precio_acompanante_q, dias_semana, horas_salida,
   cupo_defecto)
select slug, nombre, destino, descripcion, precio_q, duracion, horario, incluye, imagen_url, galeria, orden,
       hora_salida, cierre_hora_dia_anterior, horario_en, unidad_cupo, precio_acompanante_q, dias_semana, horas_salida,
       cupo_defecto
  from _tours
on conflict (slug) do nothing;

-- Con -v actualizar_tours=1: aplica el contenido completo (pisa ediciones del panel; no toca `activo`).
\if :{?actualizar_tours}
update ga.tours g set
  nombre = t.nombre, destino = t.destino, descripcion = t.descripcion, precio_q = t.precio_q,
  duracion = t.duracion, horario = t.horario, incluye = t.incluye, imagen_url = t.imagen_url,
  galeria = t.galeria, orden = t.orden, hora_salida = t.hora_salida,
  cierre_hora_dia_anterior = t.cierre_hora_dia_anterior, horario_en = coalesce(t.horario_en, g.horario_en),
  unidad_cupo = t.unidad_cupo, precio_acompanante_q = t.precio_acompanante_q, dias_semana = t.dias_semana,
  horas_salida = t.horas_salida, cupo_defecto = t.cupo_defecto,
  horas_corte = null, max_personas_web = null, pct_anticipo = null
  from _tours t where g.slug = t.slug;
\endif

-- Salidas de mañana a mañana + :dias - 1 (fecha de Guatemala), respetando días y horas.
insert into ga.salidas (tour_id, fecha, hora, cupo)
select t.id, ga.hoy_gt() + g, c.hora, c.cupo
  from _cat c
  join ga.tours t on t.slug = c.slug and t.activo
 cross join generate_series(1, :dias) g
 where extract(isodow from ga.hoy_gt() + g)::int = any (c.dias)
on conflict do nothing;

-- Subir el cupo de salidas futuras existentes (nunca bajar).
update ga.salidas s set cupo = c.cupo
  from _cat c join ga.tours t on t.slug = c.slug
 where s.tour_id = t.id and s.hora = c.hora and s.fecha > ga.hoy_gt() and s.cupo < c.cupo;

-- 3. Offroad: solo lunes a jueves. Desactiva las salidas futuras de viernes a domingo sin reservas que ocupen
-- lugar; si tienen, avisa y las deja.
do $$
declare r record;
begin
  for r in
    select s.id, s.fecha, s.hora,
           ga.ocupados(s.id) as ocupados
      from ga.salidas s join ga.tours t on t.id = s.tour_id
     where t.slug = 'acatenango-4x4' and s.activo and s.fecha > ga.hoy_gt()
       and extract(isodow from s.fecha) in (5, 6, 7)
  loop
    if exists (select 1 from ga.reservaciones x
                where x.salida_id = r.id and ga.ocupa_lugar(x.estado, x.expira_at)) then
      raise notice 'Offroad %: salida de viernes a domingo con reservas (% personas); se deja activa.', r.fecha, r.ocupados;
    else
      update ga.salidas set activo = false where id = r.id;
    end if;
  end loop;
end $$;

commit;

-- 4. Resumen ---------------------------------------------------------------------------------------------
select t.slug as tour, t.precio_q, t.hora_salida, t.cierre_hora_dia_anterior as cierre,
       count(s.id) as salidas_futuras, count(distinct s.fecha) as dias,
       string_agg(distinct to_char(s.hora, 'HH24:MI'), ', ') as horas,
       min(s.cupo) as cupo_min, max(s.cupo) as cupo_max
  from ga.tours t
  left join ga.salidas s on s.tour_id = t.id and s.activo and s.fecha > ga.hoy_gt()
 group by t.id order by t.orden;
