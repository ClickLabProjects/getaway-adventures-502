import { Injectable } from '@nestjs/common';
import { sql, type QueryExecutorProvider } from 'kysely';
import { DbService } from '../../plataforma/db/db.service';
import type { OcupacionSalidaDto, VentasDto } from './dashboard.dto';

@Injectable()
export class DashboardRepo {
  constructor(private readonly db: DbService) {}

  async ocupacion(dias: number): Promise<OcupacionSalidaDto[]> {
    const r = await sql<OcupacionSalidaDto>`
      select s.id as salida_id, s.fecha::text as fecha, to_char(s.hora, 'HH24:MI') as hora, t.id as tour_id,
             t.nombre as tour, t.unidad_cupo, s.cupo, o.n as ocupados,
             case when s.cupo > 0 then round(100.0 * o.n / s.cupo, 1)::float8 else 0 end as porcentaje
        from ga.salidas s
        join ga.tours t on t.id = s.tour_id
        cross join lateral (select ga.ocupados(s.id) as n) o
       where s.activo and s.fecha >= ga.hoy_gt() and s.fecha < ga.hoy_gt() + ${dias}::int
       order by s.fecha, s.hora nulls first, t.nombre`.execute(this.db.kysely);
    return r.rows;
  }

  /** Todo se calcula en SQL. `desde` es una fecha de Guatemala (null = todo el historial). */
  async ventas(periodo: string, ejecutor: QueryExecutorProvider = this.db.kysely): Promise<VentasDto> {
    const r = await sql<Record<string, string | number | null>>`
      with p as (
        select case ${periodo}::text
                 when '30d' then ga.hoy_gt() - 30
                 when '90d' then ga.hoy_gt() - 90
                 when '12m' then (ga.hoy_gt() - interval '12 months')::date
                 else null end as desde
      ), res as (
        select r.*, (r.created_at at time zone 'America/Guatemala')::date as dia
          from ga.reservaciones r, p
         where p.desde is null or (r.created_at at time zone 'America/Guatemala')::date >= p.desde
      )
      select
        (select count(*) from res where estado in ('confirmada', 'pagada') and cortesia_en is null)::int as ventas_n,
        (select coalesce(sum(total_q), 0) from res where estado in ('confirmada', 'pagada') and cortesia_en is null)::float8 as ventas_q,
        (select coalesce(sum(case when pg.tipo = 'pago' then pg.monto_q else -pg.monto_q end), 0)
           from ga.pagos pg
           left join ga.pagos orig on orig.id = pg.anula_pago_id, p
          where (p.desde is null or pg.recibido_el >= p.desde)
            and coalesce(orig.metodo, pg.metodo) <> 'desconocido')::float8 as cobrado_neto_q,
        (select coalesce(sum(sl.saldo_q), 0)
           from ga.reservaciones r
           join ga.salidas s on s.id = r.salida_id and s.fecha >= ga.hoy_gt()
           join ga.reservas_saldo sl on sl.reservacion_id = r.id
          where r.estado = 'confirmada')::float8 as por_cobrar_q,
        (select coalesce(sum(r.anticipo_q - sl.pagado_neto_q), 0)
           from ga.reservaciones r
           join ga.salidas s on s.id = r.salida_id and s.fecha >= ga.hoy_gt()
           join ga.reservas_saldo sl on sl.reservacion_id = r.id
          where r.estado = 'confirmada' and r.anticipo_q is not null and sl.pagado_neto_q < r.anticipo_q)::float8 as anticipos_por_cobrar_q,
        (select count(*) from ga.reservaciones r, p
          where r.cortesia_en is not null
            and (p.desde is null or (r.cortesia_en at time zone 'America/Guatemala')::date >= p.desde))::int as cortesias_n,
        (select case when count(*) = 0 then null
                else round(100.0 * count(*) filter (where estado = 'cancelada') / count(*), 1)::float8 end
           from res where estado in ('confirmada', 'pagada', 'cancelada')) as tasa_cancelacion_pct`.execute(ejecutor);
    const f = r.rows[0]!;
    return { periodo, ...f } as unknown as VentasDto;
  }
}
