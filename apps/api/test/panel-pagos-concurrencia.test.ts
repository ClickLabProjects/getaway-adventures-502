import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PREFIJO_GLOBAL } from '../src/openapi';
import { USUARIOS_PANEL } from '../src/plataforma/auth/usuarios-panel.service';
import { VERIFICADOR_TOKEN } from '../src/plataforma/auth/verificador-token';
import { Entorno, hayBaseLista, prepararSuite, URL_APP } from './ayudas-db';
import { usuariosFalsos, verificadorFalso } from './ayudas';

Logger.overrideLogger(false);
const env = new Entorno();
prepararSuite(env);

const ROLES = { 'c-dueno': 'dueno', 'c-admin': 'admin', 'c-personal': 'personal', 'c-guia': 'guia' } as const;
let app: NestFastifyApplication | undefined;

beforeAll(async () => {
  if (!(await hayBaseLista())) return;
  process.env['DATABASE_URL'] = URL_APP;
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(VERIFICADOR_TOKEN).useValue(verificadorFalso)
    .overrideProvider(USUARIOS_PANEL).useValue(usuariosFalsos({ ...ROLES }))
    .compile();
  app = modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.setGlobalPrefix(PREFIJO_GLOBAL);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
});
afterAll(() => app?.close());

const llamar = (sub: string | null, method: 'GET' | 'POST', url: string, payload?: unknown, key?: string) =>
  app!.inject({
    method, url: `/${PREFIJO_GLOBAL}${url}`, payload: payload as object | undefined,
    headers: { ...(sub ? { authorization: `Bearer valido:${sub}` } : {}), ...(key ? { 'idempotency-key': key } : {}) },
  });

/** Reserva confirmada de 2 x Q100 (total Q200). */
async function reserva(): Promise<string> {
  const e = await env.escenario({ cupo: 10 });
  return env.reservar(e.salidaId, 2, 'confirmada');
}
const hoy = async () => (await env.dev.query(`select ga.hoy_gt()::text as h`)).rows[0].h as string;
const pagar = async (id: string, monto: number, extra: Record<string, unknown> = {}) =>
  llamar('c-personal', 'POST', `/panel/reservas/${id}/pagos`,
    { metodo: 'transferencia', moneda: 'GTQ', monto, recibido_el: await hoy(), ...extra }, randomUUID());

describe('pagos simultáneos sobre la misma reserva', () => {
  it('dos pagos de Q150 sobre un total de Q200: solo uno pasa sin confirmar_excedente', async () => {
    for (let ronda = 0; ronda < 3; ronda++) {
      const id = await reserva();
      const rs = await Promise.all([pagar(id, 150), pagar(id, 150)]);
      const codigos = rs.map((r) => r.statusCode).sort();
      expect(codigos, JSON.stringify(rs.map((r) => r.body))).toEqual([201, 422]);
      expect(rs.find((r) => r.statusCode === 422)!.json().code).toBe('GA_EXCEDENTE_SIN_CONFIRMAR');
      const f = await env.dev.query(
        `select count(*)::int n, coalesce(sum(monto_q),0)::int suma from ga.pagos where reservacion_id = $1`, [id]);
      expect(f.rows[0]).toEqual({ n: 1, suma: 150 });
    }
  });

  it('con confirmar_excedente en ambos, los dos pasan y quedan registrados', async () => {
    const id = await reserva();
    const rs = await Promise.all([pagar(id, 150, { confirmar_excedente: true }), pagar(id, 150, { confirmar_excedente: true })]);
    expect(rs.map((r) => r.statusCode)).toEqual([201, 201]);
    const f = await env.dev.query(`select count(*)::int n from ga.pagos where reservacion_id = $1`, [id]);
    expect(f.rows[0].n).toBe(2);
  });
});
