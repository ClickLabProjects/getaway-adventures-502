import { Injectable } from '@nestjs/common';
import { sql, type RawBuilder } from 'kysely';
import { DbService, type Tx } from '../../plataforma/db/db.service';
import type {
  HistorialPanelDto, PagoPanelDto, ReservaDetalleDto, ReservaListaDto, ViajeroDto, ViajerosSalidaDto,
} from './panel-reservas.dto';

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);
const num = (v: string | null): number | null => (v === null ? null : Number(v));
const aFecha = (v: string) => v;

export interface FiltrosLista {
  estado?: string; tour_id?: string; salida_id?: string; desde?: string; hasta?: string; q?: string;
  vista?: 'por_confirmar' | 'esperando_anticipo';
}

export interface FilaLista {
  id: string; codigo: string; estado: string; origen: string; nombre: string; email: string; telefono: string;
  personas: number; acompanantes: number; total_q: string; anticipo_q: string | null; pct_anticipo: string | null;
  pagado_neto_q: string; saldo_q: string; estado_pago: string; anticipo_cubierto: boolean;
  creado_en: Date; confirmada_en: Date | null; expira_at: Date | null;
  salida_id: string; fecha: string; hora: string; tour_id: string; tour_slug: string; tour_nombre: string;
  /** Clave del cursor (texto con microsegundos). */
  clave: string;
}

const COLS_LISTA = sql`
  r.id, r.codigo,
  case when r.estado = 'pendiente' and r.expira_at is not null and r.expira_at <= now() then 'vencida' else r.estado end as estado,
  r.origen, r.nombre, r.email, r.telefono, r.personas, r.acompanantes, r.total_q, r.anticipo_q, r.pct_anticipo,
  sa.pagado_neto_q, sa.saldo_q, sa.estado_pago, sa.anticipo_cubierto,
  r.created_at as creado_en, r.confirmada_en, r.expira_at,
  s.id as salida_id, to_char(s.fecha, 'YYYY-MM-DD') as fecha, to_char(s.hora, 'HH24:MI') as hora,
  t.id as tour_id, t.slug as tour_slug, t.nombre as tour_nombre`;
const DESDE_LISTA = sql`
  from reservaciones r
  join salidas s on s.id = r.salida_id
  join tours t on t.id = s.tour_id
  join reservas_saldo sa on sa.reservacion_id = r.id`;

const CLAVE_TS = (col: RawBuilder<unknown>) => sql`to_char(${col} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

export function aListaDto(f: FilaLista): ReservaListaDto {
  return {
    id: f.id, codigo: f.codigo, estado: f.estado, origen: f.origen, nombre: f.nombre, email: f.email, telefono: f.telefono,
    personas: f.personas, acompanantes: f.acompanantes, total_q: Number(f.total_q), anticipo_q: num(f.anticipo_q),
    pagado_neto_q: Number(f.pagado_neto_q), saldo_q: Number(f.saldo_q), estado_pago: f.estado_pago,
    anticipo_cubierto: f.anticipo_cubierto, creado_en: f.creado_en.toISOString(), confirmada_en: iso(f.confirmada_en),
    expira_at: iso(f.expira_at), salida: { id: f.salida_id, fecha: aFecha(f.fecha), hora: f.hora },
    tour: { id: f.tour_id, slug: f.tour_slug, nombre: f.tour_nombre },
  };
}

/** Datos de la reserva bloqueada para decidir una acción. */
export interface ReservaBloqueada {
  id: string; estado: string; expira_at: Date | null; cortesia_en: Date | null; personas: number; acompanantes: number;
  precio_unitario_q: string; precio_acompanante_q: string | null; descuento_pct: string; pct_anticipo: string | null;
  salida_id: string; tour_id: string; cambios_fecha: number; cambio_tardio: boolean; pagado_neto_q: string;
  tour_precio_acompanante_q: string | null;
}

@Injectable()
export class PanelReservasRepo {
  constructor(private readonly db: DbService) {}

  /** Condiciones comunes de lista y exportación. */
  private condiciones(f: FiltrosLista): RawBuilder<unknown>[] {
    const c: RawBuilder<unknown>[] = [];
    if (f.estado === 'vencida') c.push(sql`(r.estado = 'vencida' or (r.estado = 'pendiente' and r.expira_at <= now()))`);
    else if (f.estado === 'pendiente') c.push(sql`(r.estado = 'pendiente' and (r.expira_at is null or r.expira_at > now()))`);
    else if (f.estado) c.push(sql`r.estado = ${f.estado}`);
    if (f.tour_id) c.push(sql`t.id = ${f.tour_id}`);
    if (f.salida_id) c.push(sql`s.id = ${f.salida_id}`);
    if (f.desde) c.push(sql`s.fecha >= ${f.desde}::date`);
    if (f.hasta) c.push(sql`s.fecha <= ${f.hasta}::date`);
    if (f.q) {
      const p = `%${f.q.replace(/[\\%_]/g, '\\$&')}%`;
      c.push(sql`(r.codigo ilike ${p} or r.nombre ilike ${p} or r.email ilike ${p} or r.telefono ilike ${p})`);
    }
    if (f.vista === 'por_confirmar') c.push(sql`r.estado in ('pendiente', 'vencida')`);
    if (f.vista === 'esperando_anticipo') c.push(sql`(r.estado = 'confirmada' and coalesce(r.anticipo_q, 0) > 0 and not sa.anticipo_cubierto)`);
    return c;
  }

  /** Página de reservas. `cursor` ya decodificado: { k: clave de orden, id }. */
  async listar(
    tx: Tx, f: FiltrosLista, limite: number, cursor: { k: string; id: string } | null,
  ): Promise<{ filas: FilaLista[]; hayMas: boolean }> {
    // Sin vista: lo más nuevo primero. Con vista: lo más antiguo primero (por confirmada_en, o por creación al confirmar).
    const asc = !!f.vista;
    const col = f.vista === 'esperando_anticipo' ? sql`r.confirmada_en` : sql`r.created_at`;
    const c = this.condiciones(f);
    if (cursor) {
      c.push(asc ? sql`(${col}, r.id) > (${cursor.k}::timestamptz, ${cursor.id}::uuid)` : sql`(${col}, r.id) < (${cursor.k}::timestamptz, ${cursor.id}::uuid)`);
    }
    const donde = c.length ? sql`where ${sql.join(c, sql` and `)}` : sql``;
    const orden = asc ? sql`order by ${col} asc, r.id asc` : sql`order by ${col} desc, r.id desc`;
    const r = await sql<FilaLista>`
      select ${COLS_LISTA}, ${CLAVE_TS(col)} as clave ${DESDE_LISTA} ${donde} ${orden} limit ${limite + 1}`.execute(tx);
    return { filas: r.rows.slice(0, limite), hayMas: r.rows.length > limite };
  }

  /** Filas para exportar (con el tope + 1 para detectar exceso). */
  async paraExportar(tx: Tx, f: FiltrosLista, tope: number): Promise<FilaLista[]> {
    const c = this.condiciones(f);
    const donde = c.length ? sql`where ${sql.join(c, sql` and `)}` : sql``;
    const r = await sql<FilaLista>`
      select ${COLS_LISTA}, '' as clave ${DESDE_LISTA} ${donde} order by r.created_at desc, r.id desc limit ${tope + 1}`.execute(tx);
    return r.rows;
  }

  async detalle(tx: Tx, id: string): Promise<ReservaDetalleDto | null> {
    const r = await sql<FilaLista & {
      idioma: string | null; notas: string | null; necesita_factura: boolean; subtotal_q: string; descuento_q: string;
      descuento_pct: string; precio_unitario_q: string; precio_acompanante_q: string | null; reembolsado_q: string;
      excedente_q: string; motivo_cancelacion: string | null; nota_cancelacion: string | null; cambios_fecha: number;
      cortesia_motivo: string | null; cortesia_por: string | null; cortesia_en: Date | null;
    }>`
      select ${COLS_LISTA}, '' as clave, r.idioma, r.notas, r.necesita_factura, coalesce(r.subtotal_q, r.total_q) as subtotal_q,
             r.descuento_q, r.descuento_pct, r.precio_unitario_q, r.precio_acompanante_q, sa.reembolsado_q, sa.excedente_q,
             r.motivo_cancelacion, r.nota_cancelacion, r.cambios_fecha, r.cortesia_motivo, r.cortesia_por, r.cortesia_en
      ${DESDE_LISTA} where r.id = ${id}`.execute(tx);
    const f = r.rows[0];
    if (!f) return null;
    const pagos = await sql<{
      id: string; tipo: string; anula_pago_id: string | null; metodo: string; moneda: string; monto: string;
      tipo_cambio: string | null; monto_q: string; referencia: string | null; recibido_el: string; motivo: string | null;
      registrado_por: string; creado_en: Date;
    }>`select id, tipo, anula_pago_id, metodo, moneda, monto, tipo_cambio, monto_q, referencia,
              to_char(recibido_el, 'YYYY-MM-DD') as recibido_el, motivo, registrado_por, creado_en
       from pagos where reservacion_id = ${id} order by creado_en, id`.execute(tx);
    const historial = await sql<{
      id: string; actor: string; accion: string; cambios: Record<string, unknown>; motivo: string | null; creado_en: Date;
    }>`select id, actor, accion, cambios, motivo, creado_en from reservaciones_historial
       where reservacion_id = ${id} order by creado_en, id`.execute(tx);
    return {
      ...aListaDto(f),
      idioma: f.idioma, notas: f.notas, necesita_factura: f.necesita_factura, subtotal_q: Number(f.subtotal_q),
      descuento_q: Number(f.descuento_q), descuento_pct: Number(f.descuento_pct), precio_unitario_q: Number(f.precio_unitario_q),
      precio_acompanante_q: num(f.precio_acompanante_q), pct_anticipo: num(f.pct_anticipo),
      reembolsado_q: Number(f.reembolsado_q), excedente_q: Number(f.excedente_q),
      motivo_cancelacion: f.motivo_cancelacion, nota_cancelacion: f.nota_cancelacion, cambios_fecha: f.cambios_fecha,
      cortesia: f.cortesia_en && f.cortesia_motivo ? { motivo: f.cortesia_motivo, por: f.cortesia_por, en: f.cortesia_en.toISOString() } : null,
      pagos: pagos.rows.map((p): PagoPanelDto => ({
        id: p.id, tipo: p.tipo, anula_pago_id: p.anula_pago_id, metodo: p.metodo, moneda: p.moneda, monto: Number(p.monto),
        tipo_cambio: num(p.tipo_cambio), monto_q: Number(p.monto_q), referencia: p.referencia, recibido_el: p.recibido_el,
        motivo: p.motivo, registrado_por: p.registrado_por, creado_en: p.creado_en.toISOString(),
      })),
      historial: historial.rows.map((h): HistorialPanelDto => ({
        id: h.id, actor: h.actor, accion: h.accion, cambios: h.cambios, motivo: h.motivo, creado_en: h.creado_en.toISOString(),
      })),
    };
  }

  async idPorClientRef(tx: Tx | null, clientRef: string): Promise<{ id: string; cuerpo_hash: string | null } | null> {
    const q = sql<{ id: string; cuerpo_hash: string | null }>`select id, cuerpo_hash from reservaciones where client_ref = ${clientRef}`;
    const r = await q.execute(tx ?? this.db.kysely);
    return r.rows[0] ?? null;
  }

  /** Bloquea la reserva (y solo ella) y trae lo necesario para decidir. */
  async bloquear(tx: Tx, id: string): Promise<ReservaBloqueada | null> {
    const r = await sql<ReservaBloqueada>`
      select r.id, r.estado, r.expira_at, r.cortesia_en, r.personas, r.acompanantes, r.precio_unitario_q,
             r.precio_acompanante_q, r.descuento_pct, r.pct_anticipo, r.salida_id, s.tour_id, r.cambios_fecha,
             ((s.fecha + s.hora) at time zone 'America/Guatemala' - now() < interval '48 hours') as cambio_tardio,
             ga.pagado_neto(r.id) as pagado_neto_q, t.precio_acompanante_q as tour_precio_acompanante_q
      from reservaciones r join salidas s on s.id = r.salida_id join tours t on t.id = s.tour_id
      where r.id = ${id}
      for no key update of r`.execute(tx);
    return r.rows[0] ?? null;
  }

  async cambiarEstado(tx: Tx, id: string, estado: string): Promise<void> {
    await sql`update reservaciones set estado = ${estado} where id = ${id}`.execute(tx);
  }

  async cancelar(tx: Tx, id: string, motivo: string, nota: string | null): Promise<void> {
    await sql`update reservaciones set estado = 'cancelada', motivo_cancelacion = ${motivo}, nota_cancelacion = ${nota}
              where id = ${id}`.execute(tx);
  }

  async salidaDestino(tx: Tx, id: string): Promise<{ tour_id: string; precio_q: string | null } | null> {
    const r = await sql<{ tour_id: string; precio_q: string | null }>`select tour_id, precio_q::text from salidas where id = ${id}`.execute(tx);
    return r.rows[0] ?? null;
  }

  async cambiarSalida(tx: Tx, id: string, salidaId: string): Promise<void> {
    await sql`update reservaciones set salida_id = ${salidaId} where id = ${id}`.execute(tx);
  }

  async cambiarPersonas(
    tx: Tx, id: string,
    v: { personas: number; acompanantes: number; precioAcompananteQ: number | null; subtotalQ: number; descuentoQ: number; totalQ: number; anticipoQ: number | null },
  ): Promise<void> {
    await sql`update reservaciones set personas = ${v.personas}, acompanantes = ${v.acompanantes},
                precio_acompanante_q = ${v.precioAcompananteQ}, subtotal_q = ${v.subtotalQ}, descuento_q = ${v.descuentoQ},
                total_q = ${v.totalQ}, anticipo_q = ${v.anticipoQ}
              where id = ${id}`.execute(tx);
  }

  /** Cortesía: total Q0 (el descuento cubre todo el subtotal) y sin anticipo. El trigger exige un dueño activo. */
  async cortesia(tx: Tx, id: string, motivo: string, estado: string): Promise<void> {
    await sql`update reservaciones set
                descuento_q = coalesce(subtotal_q, total_q), total_q = 0,
                anticipo_q = case when pct_anticipo is null then null else 0 end,
                cortesia_motivo = ${motivo}, cortesia_en = now(), estado = ${estado}
              where id = ${id}`.execute(tx);
  }

  async viajeros(tx: Tx, salidaId: string): Promise<ViajerosSalidaDto | null> {
    const s = await sql<{
      id: string; fecha: string; hora: string; cupo: number; activo: boolean; tour_id: string; tour_nombre: string;
      unidad_cupo: string; ocupados: number;
    }>`select s.id, to_char(s.fecha, 'YYYY-MM-DD') as fecha, to_char(s.hora, 'HH24:MI') as hora, s.cupo, s.activo,
              t.id as tour_id, t.nombre as tour_nombre, t.unidad_cupo, ga.ocupados(s.id) as ocupados
       from salidas s join tours t on t.id = s.tour_id where s.id = ${salidaId}`.execute(tx);
    const f = s.rows[0];
    if (!f) return null;
    const v = await sql<{
      reserva_id: string; codigo: string; estado: string; nombre: string; telefono: string; personas: number;
      acompanantes: number; notas: string | null; saldo_q: string; estado_pago: string;
    }>`select r.id as reserva_id, r.codigo, r.estado, r.nombre, r.telefono, r.personas, r.acompanantes, r.notas,
              sa.saldo_q, sa.estado_pago
       from reservaciones r join reservas_saldo sa on sa.reservacion_id = r.id
       where r.salida_id = ${salidaId} and ga.ocupa_lugar(r.estado, r.expira_at)
       order by r.created_at, r.id`.execute(tx);
    return {
      salida: { id: f.id, fecha: f.fecha, hora: f.hora, cupo: f.cupo, activo: f.activo },
      tour: { id: f.tour_id, nombre: f.tour_nombre, unidad_cupo: f.unidad_cupo },
      ocupados: f.ocupados,
      disponibles: Math.max(f.cupo - f.ocupados, 0),
      viajeros: v.rows.map((x): ViajeroDto => ({ ...x, saldo_q: Number(x.saldo_q) })),
    };
  }

  async auditar(tx: Tx, entidad: string, accion: string, actor: string, cambios: Record<string, unknown>): Promise<void> {
    await sql`insert into auditoria (entidad, entidad_id, accion, actor, cambios)
              values (${entidad}, null, ${accion}, ${actor}, ${JSON.stringify(cambios)}::jsonb)`.execute(tx);
  }
}
