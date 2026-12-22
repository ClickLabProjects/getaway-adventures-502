import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import type { Tx } from '../../plataforma/db/db.service';
import type { PagoDto, SaldoDto } from './pagos.dto';

interface PagoFila {
  id: string;
  reservacion_id: string;
  tipo: string;
  anula_pago_id: string | null;
  metodo: string;
  moneda: string;
  monto: string;
  tipo_cambio: string | null;
  monto_q: string;
  referencia: string | null;
  recibido_el: string;
  motivo: string | null;
  registrado_por: string;
  creado_en: Date;
}

const COLUMNAS = sql`id, reservacion_id, tipo, anula_pago_id, metodo, moneda, monto, tipo_cambio, monto_q, referencia,
  recibido_el::text as recibido_el, motivo, registrado_por, creado_en`;

const aDto = (f: PagoFila): PagoDto => ({
  id: f.id,
  reservacion_id: f.reservacion_id,
  tipo: f.tipo,
  anula_pago_id: f.anula_pago_id,
  metodo: f.metodo,
  moneda: f.moneda,
  monto: Number(f.monto),
  tipo_cambio: f.tipo_cambio === null ? null : Number(f.tipo_cambio),
  monto_q: Number(f.monto_q),
  referencia: f.referencia,
  recibido_el: f.recibido_el,
  motivo: f.motivo,
  registrado_por: f.registrado_por,
  creado_en: f.creado_en.toISOString(),
});

export interface NuevoPago {
  reservacionId: string;
  tipo: 'pago' | 'reembolso' | 'anulacion';
  anulaPagoId?: string | null;
  metodo: string;
  moneda: string;
  monto: number;
  tipoCambio?: number | null;
  /** Provisional: la base recalcula monto_q (y en anulaciones copia el original). */
  montoQ: number;
  referencia?: string | null;
  recibidoEl?: string | null;
  motivo?: string | null;
  clientRef?: string | null;
}

@Injectable()
export class PagosRepo {
  async existeReserva(tx: Tx, id: string): Promise<boolean> {
    const r = await sql<{ id: string }>`select id from ga.reservaciones where id = ${id}`.execute(tx);
    return r.rows.length > 0;
  }

  async pagoPorId(tx: Tx, id: string): Promise<PagoDto | null> {
    const r = await sql<PagoFila>`select ${COLUMNAS} from ga.pagos where id = ${id}`.execute(tx);
    return r.rows[0] ? aDto(r.rows[0]) : null;
  }

  async pagoPorClientRef(tx: Tx, clientRef: string): Promise<PagoDto | null> {
    const r = await sql<PagoFila>`select ${COLUMNAS} from ga.pagos where client_ref = ${clientRef}`.execute(tx);
    return r.rows[0] ? aDto(r.rows[0]) : null;
  }

  async listar(tx: Tx, reservacionId: string): Promise<PagoDto[]> {
    const r = await sql<PagoFila>`select ${COLUMNAS} from ga.pagos where reservacion_id = ${reservacionId}
      order by creado_en, id`.execute(tx);
    return r.rows.map(aDto);
  }

  /** Solo para este uso: confirmar el excedente vale solo dentro de la transacción actual (is_local = true). */
  async permitirExcedente(tx: Tx): Promise<void> {
    await sql`select set_config('ga.confirmar_excedente', 'on', true)`.execute(tx);
  }

  async insertar(tx: Tx, n: NuevoPago): Promise<PagoDto> {
    const r = await sql<PagoFila>`
      insert into ga.pagos (reservacion_id, tipo, anula_pago_id, metodo, moneda, monto, tipo_cambio, monto_q,
                            referencia, recibido_el, motivo, client_ref, registrado_por)
      values (${n.reservacionId}, ${n.tipo}, ${n.anulaPagoId ?? null}, ${n.metodo}, ${n.moneda}, ${n.monto},
              ${n.tipoCambio ?? null}, ${n.montoQ}, ${n.referencia ?? null},
              coalesce(${n.recibidoEl ?? null}::date, ga.hoy_gt()), ${n.motivo ?? null}, ${n.clientRef ?? null}, 'x')
      returning ${COLUMNAS}`.execute(tx);
    return aDto(r.rows[0]!);
  }

  async saldo(tx: Tx, reservacionId: string): Promise<SaldoDto> {
    const r = await sql<{
      estado: string; total_q: string; pagado_neto_q: string; reembolsado_q: string; saldo_q: string;
      excedente_q: string; estado_pago: string; anticipo_cubierto: boolean;
    }>`select r.estado, s.total_q, s.pagado_neto_q, s.reembolsado_q, s.saldo_q, s.excedente_q, s.estado_pago,
              s.anticipo_cubierto
       from ga.reservas_saldo s join ga.reservaciones r on r.id = s.reservacion_id
       where s.reservacion_id = ${reservacionId}`.execute(tx);
    const f = r.rows[0]!;
    return {
      estado_reserva: f.estado,
      total_q: Number(f.total_q),
      pagado_neto_q: Number(f.pagado_neto_q),
      reembolsado_q: Number(f.reembolsado_q),
      saldo_q: Number(f.saldo_q),
      excedente_q: Number(f.excedente_q),
      estado_pago: f.estado_pago,
      anticipo_cubierto: f.anticipo_cubierto,
    };
  }
}
