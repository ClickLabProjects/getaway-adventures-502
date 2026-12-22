import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DbService, type Tx } from '../../plataforma/db/db.service';
import type { ClienteDto, ListarClientesEntrada } from './clientes.dto';

interface Fila {
  email: string; nombre: string; telefono: string; reservas: number; reservas_activas: number; viajeros: number;
  total_q: string; pagado_q: string; acepta_promos: boolean; primera_reserva: string; ultima_reserva: string;
  ultimo_viaje: string; tours: string[]; ultima_txt: string;
}

const aDto = ({ ultima_txt: _u, ...f }: Fila): ClienteDto => ({ ...f, total_q: Number(f.total_q), pagado_q: Number(f.pagado_q) });
const escaparLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

@Injectable()
export class ClientesRepo {
  constructor(private readonly db: DbService) {}

  /** Página por (última reserva desc, correo). Trae una fila de más para saber si hay siguiente. */
  async listar(f: ListarClientesEntrada, cursor: { u: string; e: string } | null): Promise<{ filas: Fila[]; limite: number }> {
    const cond = [sql`true`];
    if (f.segmento === 'recurrentes') cond.push(sql`reservas >= 2`);
    if (f.segmento === 'nuevos') cond.push(sql`(primera_reserva at time zone 'America/Guatemala')::date >= ga.hoy_gt() - 30`);
    if (f.segmento === 'activos') cond.push(sql`reservas_activas > 0`);
    if (f.segmento === 'inactivos') cond.push(sql`reservas_activas = 0`);
    if (f.acepta !== undefined) cond.push(sql`acepta_promos = ${f.acepta}`);
    if (f.q) {
      const p = `%${escaparLike(f.q)}%`;
      cond.push(sql`(email ilike ${p} or nombre ilike ${p} or telefono ilike ${p})`);
    }
    if (cursor) cond.push(sql`(ultima_reserva, email) < (${cursor.u}::timestamptz, ${cursor.e}::text)`);
    const r = await sql<Fila>`
      select email, nombre, telefono, reservas, reservas_activas, viajeros, total_q::text, pagado_q::text, acepta_promos,
             primera_reserva::text, ultima_reserva::text, ultimo_viaje::text, tours, to_char(ultima_reserva at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as ultima_txt
        from ga.clientes where ${sql.join(cond, sql` and `)}
       order by ultima_reserva desc, email desc limit ${f.limite + 1}`.execute(this.db.kysely);
    return { filas: r.rows, limite: f.limite };
  }

  async existe(tx: Tx, email: string): Promise<boolean> {
    const r = await sql<{ n: number }>`select 1 as n from ga.clientes where email = ${email}`.execute(tx);
    return r.rows.length > 0;
  }

  async guardarConsentimiento(tx: Tx, email: string, acepta: boolean): Promise<void> {
    await sql`insert into ga.consentimientos (email, acepta, origen) values (${email}, ${acepta}, 'panel')`.execute(tx);
  }

  /** La función de la base valida al dueño, rechaza con GA014 y deja su propia fila de auditoría. */
  async anonimizar(tx: Tx, email: string): Promise<number> {
    const r = await sql<{ n: number }>`select ga.anonimizar_cliente(${email}) as n`.execute(tx);
    return r.rows[0]!.n;
  }

  async todos(tx: Tx, limite: number): Promise<Fila[]> {
    const r = await sql<Fila>`
      select email, nombre, telefono, reservas, reservas_activas, viajeros, total_q::text, pagado_q::text, acepta_promos,
             primera_reserva::text, ultima_reserva::text, ultimo_viaje::text, tours, to_char(ultima_reserva at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as ultima_txt
        from ga.clientes order by ultima_reserva desc, email desc limit ${limite}`.execute(tx);
    return r.rows;
  }

  /** Auditoría de la exportación: solo el número de filas, nunca correos. */
  async auditarExportacion(tx: Tx, actor: string, filas: number): Promise<void> {
    await sql`insert into ga.auditoria (entidad, entidad_id, accion, actor, cambios)
              values ('cliente', null, 'exportar', ${actor}, ${JSON.stringify({ filas })}::jsonb)`.execute(tx);
  }
}

export { aDto };
export type { Fila };
