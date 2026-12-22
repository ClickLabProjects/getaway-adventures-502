import { Injectable } from '@nestjs/common';
import { sql, type Kysely } from 'kysely';
import { DbService, type BaseDatos, type Tx } from '../../plataforma/db/db.service';
import type { CrearTour, EditarSalida, EditarTour, SalidaPanelDto, TourPanelDto } from './panel-catalogo.dto';

const hh = (col: string) => sql<string | null>`to_char(${sql.ref(col)}, 'HH24:MI')`;
const num = (v: string | null): number | null => (v === null ? null : Number(v));

@Injectable()
export class PanelCatalogoRepo {
  constructor(private readonly db: DbService) {}

  private seleccion(e: Kysely<BaseDatos> | Tx) {
    return e.selectFrom('tours').select([
      'id', 'slug', 'nombre', 'destino', 'descripcion', 'imagen_url', 'precio_q', 'duracion', 'incluye',
      'punto_salida', 'activo', 'orden', 'horario', 'galeria', 'lat', 'lng', 'nombre_en', 'destino_en',
      'descripcion_en', 'duracion_en', 'punto_salida_en', 'horario_en', 'incluye_en', 'horas_corte',
      'max_personas_web', 'pct_anticipo', 'precio_acompanante_q', 'unidad_cupo', 'dias_semana', 'cupo_defecto',
      hh('hora_salida').as('hora_salida'),
      hh('cierre_hora_dia_anterior').as('cierre_hora_dia_anterior'),
      sql<string[] | null>`(select array_agg(to_char(h, 'HH24:MI') order by h) from unnest(horas_salida) h)`.as('horas_salida'),
      sql<string>`to_char(actualizado_en at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as('actualizado_en'),
    ]);
  }

  private aDto(f: Awaited<ReturnType<ReturnType<PanelCatalogoRepo['seleccion']>['executeTakeFirstOrThrow']>>): TourPanelDto {
    return {
      ...f,
      precio_q: Number(f.precio_q), lat: num(f.lat), lng: num(f.lng),
      pct_anticipo: num(f.pct_anticipo), precio_acompanante_q: num(f.precio_acompanante_q),
      dias_semana: f.dias_semana ? f.dias_semana.map(Number) : null,
    };
  }

  async listar(): Promise<TourPanelDto[]> {
    const filas = await this.seleccion(this.db.kysely).orderBy('orden').orderBy('nombre').execute();
    return filas.map((f) => this.aDto(f));
  }

  async porId(id: string, tx?: Tx): Promise<TourPanelDto | null> {
    const f = await this.seleccion(tx ?? this.db.kysely).where('id', '=', id).executeTakeFirst();
    return f ? this.aDto(f) : null;
  }

  private valores(c: CrearTour | EditarTour): Record<string, unknown> {
    const v: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(c)) {
      if (x === undefined) continue;
      v[k] = k === 'horas_salida' && Array.isArray(x) ? sql`${x}::time[]` : x;
    }
    return v;
  }

  async crear(tx: Tx, c: CrearTour): Promise<string> {
    const r = await tx.insertInto('tours').values(this.valores(c) as never).returning('id').executeTakeFirstOrThrow();
    return r.id;
  }

  /** Actualiza solo si `actualizado_en` coincide; devuelve false si no hay fila (no existe o cambió). */
  async editar(tx: Tx, id: string, version: string, c: EditarTour): Promise<boolean> {
    const r = await tx
      .updateTable('tours')
      .set(this.valores(c) as never)
      .where('id', '=', id)
      .where(sql<boolean>`actualizado_en = ${version}::timestamptz`)
      .returning('id')
      .executeTakeFirst();
    return !!r;
  }

  async existe(tx: Tx, id: string): Promise<boolean> {
    return !!(await tx.selectFrom('tours').select('id').where('id', '=', id).executeTakeFirst());
  }

  async tourParaGenerar(tx: Tx, id: string) {
    return tx
      .selectFrom('tours')
      .select([
        'id', 'dias_semana', 'cupo_defecto',
        sql<string[] | null>`(select array_agg(to_char(h, 'HH24:MI') order by h) from unnest(horas_salida) h)`.as('horas_salida'),
        hh('hora_salida').as('hora_salida'),
      ])
      .where('id', '=', id)
      .executeTakeFirst();
  }

  async hoy(): Promise<string> {
    const r = await sql<{ h: string }>`select ga.hoy_gt()::text as h`.execute(this.db.kysely);
    return r.rows[0]!.h;
  }

  async generar(tx: Tx, tourId: string, desde: string, hasta: string, dias: number[], horas: string[], cupo: number) {
    const candidatas = await sql<{ n: number }>`
      select count(*)::int as n from generate_series(${desde}::date, ${hasta}::date, interval '1 day') d
      cross join unnest(${horas}::time[]) h
      where extract(isodow from d)::int = any(${dias}::int[])`.execute(tx);
    const creadas = await sql<{ id: string }>`
      insert into salidas (tour_id, fecha, hora, cupo)
      select ${tourId}::uuid, d::date, h, ${cupo}::int
      from generate_series(${desde}::date, ${hasta}::date, interval '1 day') d
      cross join unnest(${horas}::time[]) h
      where extract(isodow from d)::int = any(${dias}::int[])
      on conflict (tour_id, fecha, hora) do nothing
      returning id`.execute(tx);
    const total = candidatas.rows[0]!.n;
    return { creadas: creadas.rows.length, omitidas: total - creadas.rows.length };
  }

  private salidaSql(whereSql: ReturnType<typeof sql>) {
    return sql<SalidaPanelDto & { precio_q: string | null }>`
      select s.id, s.tour_id, to_char(s.fecha, 'YYYY-MM-DD') as fecha, to_char(s.hora, 'HH24:MI') as hora,
             s.cupo, ga.ocupados(s.id) as ocupados, s.precio_q, s.activo,
             (select count(*)::int from reservaciones r where r.salida_id = s.id and ga.ocupa_lugar(r.estado, r.expira_at)) as reservas_activas
      from salidas s where ${whereSql} order by s.fecha, s.hora, s.id`;
  }

  async salidas(tourId: string, desde: string, hasta: string): Promise<SalidaPanelDto[]> {
    const r = await this.salidaSql(sql`s.tour_id = ${tourId} and s.fecha between ${desde}::date and ${hasta}::date`).execute(this.db.kysely);
    return r.rows.map((x) => ({ ...x, precio_q: num(x.precio_q) }));
  }

  async salidaPorId(tx: Tx, id: string): Promise<SalidaPanelDto | null> {
    const r = await this.salidaSql(sql`s.id = ${id}`).execute(tx);
    const x = r.rows[0];
    return x ? { ...x, precio_q: num(x.precio_q) } : null;
  }

  async editarSalida(tx: Tx, id: string, c: EditarSalida): Promise<boolean> {
    const r = await tx.updateTable('salidas').set(c as never).where('id', '=', id).returning('id').executeTakeFirst();
    return !!r;
  }
}

