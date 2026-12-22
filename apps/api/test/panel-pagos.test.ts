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

const ROLES = { 'p-dueno': 'dueno', 'p-admin': 'admin', 'p-personal': 'personal', 'p-guia': 'guia' } as const;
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

/** Reserva confirmada de `personas` x Q100 (total = personas*100). */
async function reserva(personas = 2): Promise<string> {
  const e = await env.escenario({ cupo: 10 });
  return env.reservar(e.salidaId, personas, 'confirmada');
}
const hoy = async () => (await env.dev.query(`select ga.hoy_gt()::text as h`)).rows[0].h as string;
const cuerpoPago = async (extra: Record<string, unknown> = {}) => ({
  metodo: 'transferencia', moneda: 'GTQ', monto: 50, recibido_el: await hoy(), ...extra,
});
const pagar = async (id: string, extra: Record<string, unknown> = {}, sub = 'p-personal', key = randomUUID()) =>
  llamar(sub, 'POST', `/panel/reservas/${id}/pagos`, await cuerpoPago(extra), key);
const estado = async (id: string) =>
  (await env.dev.query(`select estado from ga.reservaciones where id = $1`, [id])).rows[0].estado as string;

describe('POST /panel/reservas/:id/pagos', () => {
  it('201 pago en Q con saldo actualizado; cuerpo estricto y sin monto_q', async () => {
    const id = await reserva();
    const r = await pagar(id, { referencia: 'BAC-1' });
    expect(r.statusCode).toBe(201);
    const j = r.json();
    expect(j.pago).toMatchObject({ tipo: 'pago', metodo: 'transferencia', moneda: 'GTQ', monto: 50, monto_q: 50, tipo_cambio: null, referencia: 'BAC-1', reservacion_id: id });
    expect(j.pago.registrado_por).toBe('panel:p-personal');
    expect(j.saldo).toMatchObject({ total_q: 200, pagado_neto_q: 50, saldo_q: 150, estado_pago: 'parcial', estado_reserva: 'confirmada' });
    expect((await pagar(id, { monto_q: 1 })).statusCode).toBe(400);
    expect((await pagar(id, { metodo: 'desconocido' })).statusCode).toBe(400);
    expect((await pagar(id, { extra: 1 })).statusCode).toBe(400);
  });

  it('pagar el total pasa la reserva a pagada', async () => {
    const id = await reserva();
    const r = await pagar(id, { monto: 200 });
    expect(r.json().saldo).toMatchObject({ estado_pago: 'pagado', estado_reserva: 'pagada', saldo_q: 0 });
    expect(await estado(id)).toBe('pagada');
  });

  it('sin token 401, guía 403, personal/admin/dueño 201', async () => {
    const id = await reserva();
    const sin = await llamar(null, 'POST', `/panel/reservas/${id}/pagos`, await cuerpoPago(), randomUUID());
    expect(sin.statusCode).toBe(401);
    expect((await pagar(id, {}, 'p-guia')).statusCode).toBe(403);
    for (const s of ['p-personal', 'p-admin', 'p-dueno']) expect((await pagar(id, { monto: 10 }, s)).statusCode).toBe(201);
  });

  it('Idempotency-Key: obligatoria; misma clave y cuerpo = mismo pago (200); otro cuerpo 409', async () => {
    const id = await reserva();
    const sinClave = await llamar('p-personal', 'POST', `/panel/reservas/${id}/pagos`, await cuerpoPago());
    expect(sinClave.statusCode).toBe(400);
    expect(sinClave.json().code).toBe('GA_VALIDACION');
    const key = randomUUID();
    const a = await pagar(id, {}, 'p-personal', key);
    const b = await pagar(id, {}, 'p-personal', key);
    expect([a.statusCode, b.statusCode]).toEqual([201, 200]);
    expect(b.json().pago.id).toBe(a.json().pago.id);
    expect(b.json().saldo.pagado_neto_q).toBe(50);
    const c = await pagar(id, { monto: 60 }, 'p-personal', key);
    expect(c.statusCode).toBe(409);
    expect(c.json().code).toBe('GA_IDEMPOTENCIA_CONFLICTO');
    const n = await env.dev.query(`select count(*)::int n from ga.pagos where reservacion_id = $1`, [id]);
    expect(n.rows[0].n).toBe(1);
  });

  it('peticiones simultáneas con la misma clave crean un solo pago', async () => {
    const id = await reserva();
    const key = randomUUID();
    const rs = await Promise.all([1, 2, 3].map(() => pagar(id, {}, 'p-personal', key)));
    expect(rs.map((r) => r.statusCode).sort()).toEqual([200, 200, 201]);
    expect(new Set(rs.map((r) => r.json().pago.id)).size).toBe(1);
  });

  it('excedente: 422 GA_EXCEDENTE_SIN_CONFIRMAR; con confirmar_excedente pasa y el ajuste no se filtra a la sesión', async () => {
    const id = await reserva();
    const r = await pagar(id, { monto: 250 });
    expect(r.statusCode).toBe(422);
    expect(r.json().code).toBe('GA_EXCEDENTE_SIN_CONFIRMAR');
    const ok = await pagar(id, { monto: 250, confirmar_excedente: true });
    expect(ok.statusCode).toBe(201);
    expect(ok.json().saldo).toMatchObject({ excedente_q: 50, saldo_q: 0, estado_reserva: 'pagada' });
    // Un pago posterior de otra reserva sin confirmar sigue rechazado (el GUC era local a la transacción).
    const otra = await reserva();
    expect((await pagar(otra, { monto: 250 })).statusCode).toBe(422);
  });

  it('USD: monto_q = monto x tipo de cambio; exige tipo_cambio y rango', async () => {
    const id = await reserva();
    const r = await pagar(id, { metodo: 'efectivo_usd', moneda: 'USD', monto: 10, tipo_cambio: 7.65 });
    expect(r.statusCode).toBe(201);
    expect(r.json().pago).toMatchObject({ monto: 10, tipo_cambio: 7.65, monto_q: 76.5, moneda: 'USD' });
    expect(r.json().saldo).toMatchObject({ pagado_neto_q: 76.5, saldo_q: 123.5 });
    expect((await pagar(id, { metodo: 'efectivo_usd', moneda: 'USD', monto: 10 })).statusCode).toBe(400);
    expect((await pagar(id, { metodo: 'efectivo_q', moneda: 'USD', monto: 10, tipo_cambio: 7.7 })).statusCode).toBe(400);
    expect((await pagar(id, { moneda: 'GTQ', tipo_cambio: 7.7 })).statusCode).toBe(400);
    const fuera = await pagar(id, { moneda: 'USD', monto: 10, tipo_cambio: 30 });
    expect(fuera.statusCode).toBe(422);
  });

  it('fecha de recepción: futura o de hace más de 30 días → 400; reserva inexistente 404; id inválido 400', async () => {
    const id = await reserva();
    const f = (await env.dev.query(`select (ga.hoy_gt() + 1)::text a, (ga.hoy_gt() - 31)::text b`)).rows[0];
    expect((await pagar(id, { recibido_el: f.a })).statusCode).toBe(422);
    expect((await pagar(id, { recibido_el: f.b })).statusCode).toBe(422);
    expect((await pagar(randomUUID())).statusCode).toBe(404);
    expect((await pagar('no-uuid')).statusCode).toBe(400);
  });

  it('reserva pendiente no admite pagos: 409 GA_TRANSICION_INVALIDA', async () => {
    const e = await env.escenario({ cupo: 10 });
    const id = await env.reservar(e.salidaId, 2, 'pendiente');
    const r = await pagar(id);
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('GA_TRANSICION_INVALIDA');
  });
});

describe('POST /panel/pagos/:id/anular', () => {
  it('admin anula: fila nueva, original intacto, la reserva vuelve a confirmada', async () => {
    const id = await reserva();
    const p = (await pagar(id, { monto: 200 })).json().pago;
    expect(await estado(id)).toBe('pagada');
    const r = await llamar('p-admin', 'POST', `/panel/pagos/${p.id}/anular`, { motivo: 'Error de captura' });
    expect(r.statusCode).toBe(201);
    expect(r.json().pago).toMatchObject({ tipo: 'anulacion', anula_pago_id: p.id, monto_q: 200, motivo: 'Error de captura' });
    expect(r.json().saldo).toMatchObject({ pagado_neto_q: 0, estado_reserva: 'confirmada' });
    const orig = (await env.dev.query(`select tipo, monto_q::float from ga.pagos where id = $1`, [p.id])).rows[0];
    expect(orig).toEqual({ tipo: 'pago', monto_q: 200 });
  });

  it('personal y guía → 403; sin token 401; dueño ok; motivo obligatorio; inexistente 404', async () => {
    const id = await reserva();
    const p = (await pagar(id)).json().pago;
    const url = `/panel/pagos/${p.id}/anular`;
    expect((await llamar('p-personal', 'POST', url, { motivo: 'x' })).statusCode).toBe(403);
    expect((await llamar('p-guia', 'POST', url, { motivo: 'x' })).statusCode).toBe(403);
    expect((await llamar(null, 'POST', url, { motivo: 'x' })).statusCode).toBe(401);
    expect((await llamar('p-admin', 'POST', url, {})).statusCode).toBe(400);
    expect((await llamar('p-admin', 'POST', url, { motivo: '  ' })).statusCode).toBe(400);
    expect((await llamar('p-admin', 'POST', `/panel/pagos/${randomUUID()}/anular`, { motivo: 'x' })).statusCode).toBe(404);
    expect((await llamar('p-dueno', 'POST', url, { motivo: 'x' })).statusCode).toBe(201);
  });

  it('anulación doble → 409 GA_PAGO_YA_ANULADO; anular una anulación → 409', async () => {
    const id = await reserva();
    const p = (await pagar(id)).json().pago;
    const a = await llamar('p-admin', 'POST', `/panel/pagos/${p.id}/anular`, { motivo: 'uno' });
    const b = await llamar('p-admin', 'POST', `/panel/pagos/${p.id}/anular`, { motivo: 'dos' });
    expect(b.statusCode).toBe(409);
    expect(b.json().code).toBe('GA_PAGO_YA_ANULADO');
    const c = await llamar('p-admin', 'POST', `/panel/pagos/${a.json().pago.id}/anular`, { motivo: 'tres' });
    expect(c.statusCode).toBe(409);
  });

  it('anular un pago ya reembolsado → 422 GA_REEMBOLSO_EXCEDE', async () => {
    const id = await reserva();
    const p = (await pagar(id, { monto: 100 })).json().pago;
    await llamar('p-admin', 'POST', `/panel/reservas/${id}/reembolsos`, { monto_q: 80, metodo: 'transferencia', motivo: 'clima' });
    const r = await llamar('p-admin', 'POST', `/panel/pagos/${p.id}/anular`, { motivo: 'x' });
    expect(r.statusCode).toBe(422);
    expect(r.json().code).toBe('GA_REEMBOLSO_EXCEDE');
  });
});

describe('POST /panel/reservas/:id/reembolsos', () => {
  it('admin reembolsa parte: saldo neto baja; la pagada vuelve a confirmada', async () => {
    const id = await reserva();
    await pagar(id, { monto: 200 });
    const r = await llamar('p-admin', 'POST', `/panel/reservas/${id}/reembolsos`, { monto_q: 80, metodo: 'transferencia', motivo: 'Clima' });
    expect(r.statusCode).toBe(201);
    expect(r.json().pago).toMatchObject({ tipo: 'reembolso', monto_q: 80, moneda: 'GTQ', motivo: 'Clima' });
    expect(r.json().saldo).toMatchObject({ pagado_neto_q: 120, reembolsado_q: 80, saldo_q: 80, estado_reserva: 'confirmada' });
  });

  it('más que lo pagado neto → 422 GA_REEMBOLSO_EXCEDE; sin pagos también', async () => {
    const id = await reserva();
    const sinPagos = await llamar('p-admin', 'POST', `/panel/reservas/${id}/reembolsos`, { monto_q: 1, metodo: 'efectivo_q', motivo: 'x' });
    expect(sinPagos.statusCode).toBe(422);
    await pagar(id, { monto: 100 });
    await llamar('p-admin', 'POST', `/panel/reservas/${id}/reembolsos`, { monto_q: 60, metodo: 'efectivo_q', motivo: 'x' });
    const r = await llamar('p-admin', 'POST', `/panel/reservas/${id}/reembolsos`, { monto_q: 50, metodo: 'efectivo_q', motivo: 'x' });
    expect(r.statusCode).toBe(422);
    expect(r.json().code).toBe('GA_REEMBOLSO_EXCEDE');
  });

  it('personal/guía 403; sin token 401; validación estricta; reserva inexistente 404', async () => {
    const id = await reserva();
    const url = `/panel/reservas/${id}/reembolsos`;
    const ok = { monto_q: 10, metodo: 'efectivo_q', motivo: 'x' };
    expect((await llamar('p-personal', 'POST', url, ok)).statusCode).toBe(403);
    expect((await llamar('p-guia', 'POST', url, ok)).statusCode).toBe(403);
    expect((await llamar(null, 'POST', url, ok)).statusCode).toBe(401);
    for (const mal of [{ ...ok, motivo: '' }, { ...ok, monto_q: 0 }, { ...ok, monto_q: 1.234 }, { ...ok, metodo: 'efectivo_usd' }, { ...ok, metodo: 'desconocido' }, { ...ok, moneda: 'USD' }]) {
      expect((await llamar('p-admin', 'POST', url, mal)).statusCode).toBe(400);
    }
    expect((await llamar('p-admin', 'POST', `/panel/reservas/${randomUUID()}/reembolsos`, ok)).statusCode).toBe(404);
  });
});

describe('GET /panel/reservas/:id/pagos', () => {
  it('lista pagos en orden con el saldo; personal ok, guía 403, sin token 401, inexistente 404', async () => {
    const id = await reserva();
    const p = (await pagar(id, { monto: 100 })).json().pago;
    await llamar('p-admin', 'POST', `/panel/reservas/${id}/reembolsos`, { monto_q: 30, metodo: 'efectivo_q', motivo: 'x' });
    const r = await llamar('p-personal', 'GET', `/panel/reservas/${id}/pagos`);
    expect(r.statusCode).toBe(200);
    const j = r.json();
    expect(j.pagos.map((x: { tipo: string }) => x.tipo)).toEqual(['pago', 'reembolso']);
    expect(j.pagos[0].id).toBe(p.id);
    expect(j.saldo).toMatchObject({ total_q: 200, pagado_neto_q: 70, saldo_q: 130, reembolsado_q: 30, estado_pago: 'parcial' });
    expect(Object.keys(j.pagos[0]).sort()).toEqual(['anula_pago_id', 'creado_en', 'id', 'metodo', 'moneda', 'monto', 'monto_q', 'motivo', 'recibido_el', 'referencia', 'registrado_por', 'reservacion_id', 'tipo', 'tipo_cambio']);
    expect((await llamar('p-guia', 'GET', `/panel/reservas/${id}/pagos`)).statusCode).toBe(403);
    expect((await llamar(null, 'GET', `/panel/reservas/${id}/pagos`)).statusCode).toBe(401);
    expect((await llamar('p-personal', 'GET', `/panel/reservas/${randomUUID()}/pagos`)).statusCode).toBe(404);
  });
});
