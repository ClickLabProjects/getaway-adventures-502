import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';

/**
 * Único helper de usuarios del panel de prueba. `ga.usuarios_panel` es estado global: los archivos de prueba
 * se ejecutan en serie (vitest.config.ts: fileParallelism=false) y todo lo que se cree aquí se borra al terminar.
 * `dev` debe ser el pool del dueño de la base (ga_app no inserta en usuarios_panel).
 */
export interface OpcionesUsuario {
  rol?: string;
  activo?: boolean;
}

/** Crea usuarios del panel (por defecto dueños activos) y devuelve sus sub. */
export async function crearUsuariosPanel(dev: Pool, cuantos = 1, prefijo = 'dueno', opts: OpcionesUsuario = {}): Promise<string[]> {
  const subs: string[] = [];
  for (let i = 0; i < cuantos; i++) {
    const sub = `${prefijo}-${randomUUID()}`;
    await dev.query(
      `insert into ga.usuarios_panel (cognito_sub, email, rol, activo) values ($1, $2, $3, $4)`,
      [sub, `${sub}@prueba.test`, opts.rol ?? 'dueno', opts.activo ?? true],
    );
    subs.push(sub);
  }
  return subs;
}

/** Borra usuarios de prueba (con triggers apagados: el último dueño activo violaría GA013) y su auditoría. */
export async function borrarUsuariosPanel(dev: Pool, subs: string[]): Promise<void> {
  const c = await dev.connect();
  try {
    await c.query('begin');
    await c.query('set local session_replication_role = replica');
    await c.query('delete from ga.usuarios_panel where cognito_sub = any($1)', [subs]);
    await c.query(`delete from ga.auditoria where (entidad = 'usuario_panel' and entidad_id = any($1)) or actor = any($2)`, [
      subs,
      subs.map((s) => `panel:${s}`),
    ]);
    await c.query('commit');
  } catch (e) {
    await c.query('rollback').catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

/** Crea dueños activos, corre `fn` y los borra pase lo que pase. */
export async function conDuenosActivos<T>(dev: Pool, cuantos: number, fn: (subs: string[]) => Promise<T>, opts: OpcionesUsuario = {}): Promise<T> {
  const subs = await crearUsuariosPanel(dev, cuantos, 'dueno', opts);
  try {
    return await fn(subs);
  } finally {
    await borrarUsuariosPanel(dev, subs);
  }
}

/**
 * Transacción que se revierte siempre y en la que no hay más dueños activos que los que cree `fn`:
 * los demás se desactivan dentro de la transacción (con triggers apagados). Para pruebas de GA013.
 */
export async function enTransaccionSinOtrosDuenos(dev: Pool, fn: (c: PoolClient) => Promise<void>): Promise<void> {
  const c = await dev.connect();
  try {
    await c.query('begin');
    await c.query('set local session_replication_role = replica');
    await c.query(`update ga.usuarios_panel set activo = false where rol = 'dueno' and activo`);
    await c.query('set local session_replication_role = origin');
    await fn(c);
  } finally {
    await c.query('rollback').catch(() => undefined);
    c.release();
  }
}
