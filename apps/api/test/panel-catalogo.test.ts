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

let app: NestFastifyApplication | undefined;
beforeAll(async () => {
  if (!(await hayBaseLista())) return;
  process.env['DATABASE_URL'] = URL_APP;
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(VERIFICADOR_TOKEN).useValue(verificadorFalso)
    .overrideProvider(USUARIOS_PANEL)
    .useValue(usuariosFalsos({ d: 'dueno', a: 'admin', p: 'personal', g: 'guia' }))
    .compile();
  app = modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.setGlobalPrefix(PREFIJO_GLOBAL);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
});
afterAll(() => app?.close());

const U = `/${PREFIJO_GLOBAL}/panel`;
function pedir(rol: string, method: 'GET' | 'POST' | 'PATCH', url: string, payload?: unknown, headers: Record<string, string> = {}) {
  return app!.inject({ method, url: `${U}${url}`, payload: payload as never, headers: { authorization: `Bearer valido:${rol}`, ...headers } });
}
const json = (r: { body: string }) => JSON.parse(r.body) as Record<string, any>;

async function nuevoTour(extra: Record<string, unknown> = {}) {
  const r = await pedir('a', 'POST', '/tours', { slug: `pc-${randomUUID()}`, nombre: 'Tour PC', destino: 'Destino falso', precio_q: 150, ...extra });
  expect(r.statusCode, r.body).toBe(201);
  const t = json(r);
  env.registrarTour(t['id']);
  return t;
}
const hoyMas = async (n: number) => (await env.dev.query(`select (ga.hoy_gt() + $1::int)::text as h`, [n])).rows[0].h as string;

describe('panel-catalogo: tours', () => {
  it('sin token 401; guía denegado en todo', async () => {
    const sin = await app!.inject({ method: 'GET', url: `${U}/tours` });
    expect(sin.statusCode).toBe(401);
    expect((await pedir('g', 'GET', '/tours')).statusCode).toBe(403);
    expect((await pedir('g', 'GET', `/tours/${randomUUID()}/salidas`)).statusCode).toBe(403);
  });

  it('admin crea; personal y dueño leen; personal no crea ni edita', async () => {
    const t = await nuevoTour({ dias_semana: [6, 7], horas_salida: ['08:00', '14:30'], cupo_defecto: 8, hora_salida: '08:00' });
    expect(t['precio_q']).toBe(150);
    expect(t['horas_salida']).toEqual(['08:00', '14:30']);
    expect(t['dias_semana']).toEqual([6, 7]);
    expect(t['actualizado_en']).toMatch(/Z$/);
    expect((await pedir('p', 'POST', '/tours', { slug: `pc-${randomUUID()}`, nombre: 'x', destino: 'y', precio_q: 1 })).statusCode).toBe(403);
    expect((await pedir('p', 'PATCH', `/tours/${t['id']}`, { nombre: 'Z' }, { 'if-match': t['actualizado_en'] })).statusCode).toBe(403);
    const lista = await pedir('p', 'GET', '/tours');
    expect(lista.statusCode).toBe(200);
    expect((json(lista) as unknown as any[]).some((x) => x['id'] === t['id'])).toBe(true);
    const det = await pedir('d', 'GET', `/tours/${t['id']}`);
    expect(json(det)['slug']).toBe(t['slug']);
    expect((await pedir('p', 'GET', `/tours/${randomUUID()}`)).statusCode).toBe(404);
  });

  it('zod estricto: campo desconocido y slug repetido', async () => {
    const t = await nuevoTour();
    const raro = await pedir('a', 'POST', '/tours', { slug: `pc-${randomUUID()}`, nombre: 'x', destino: 'y', precio_q: 1, hackeo: 1 });
    expect(raro.statusCode).toBe(400);
    expect(json(raro)['code']).toBe('GA_VALIDACION');
    const dup = await pedir('a', 'POST', '/tours', { slug: t['slug'], nombre: 'x', destino: 'y', precio_q: 1 });
    expect(dup.statusCode).toBe(409);
    expect(json(dup)['code']).toBe('GA_DUPLICADO');
  });

  it('PATCH exige If-Match y detecta versión vieja', async () => {
    const t = await nuevoTour();
    const sin = await pedir('a', 'PATCH', `/tours/${t['id']}`, { nombre: 'Nuevo' });
    expect(sin.statusCode).toBe(428);
    const mal = await pedir('a', 'PATCH', `/tours/${t['id']}`, { nombre: 'Nuevo' }, { 'if-match': 'x' });
    expect(mal.statusCode).toBe(400);
    const ok = await pedir('a', 'PATCH', `/tours/${t['id']}`, { nombre: 'Nuevo', pct_anticipo: 40 }, { 'if-match': t['actualizado_en'] });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(json(ok)['nombre']).toBe('Nuevo');
    expect(json(ok)['pct_anticipo']).toBe(40);
    expect(json(ok)['actualizado_en']).not.toBe(t['actualizado_en']);
    // Con la versión anterior: conflicto.
    const viejo = await pedir('a', 'PATCH', `/tours/${t['id']}`, { nombre: 'Otro' }, { 'if-match': t['actualizado_en'] });
    expect(viejo.statusCode).toBe(409);
    expect(json(viejo)['code']).toBe('GA_CONFLICTO_VERSION');
    // Con la nueva (entre comillas) funciona; inexistente: 404.
    const comillas = await pedir('a', 'PATCH', `/tours/${t['id']}`, { activo: false }, { 'if-match': `"${json(ok)['actualizado_en']}"` });
    expect(comillas.statusCode).toBe(200);
    expect(json(comillas)['activo']).toBe(false);
    expect((await pedir('a', 'PATCH', `/tours/${randomUUID()}`, { nombre: 'x' }, { 'if-match': t['actualizado_en'] })).statusCode).toBe(404);
  });
});

describe('panel-catalogo: salidas', () => {
  it('generar con días y horas del cuerpo; repetir omite todo', async () => {
    const t = await nuevoTour();
    const desde = await hoyMas(30);
    const hasta = await hoyMas(36); // 7 días: exactamente un lunes..domingo completo de 7 fechas
    const cuerpo = { desde, hasta, dias_semana: [1, 2, 3, 4, 5, 6, 7], horas: ['08:00', '14:00'], cupo: 6 };
    const r = await pedir('p', 'POST', `/tours/${t['id']}/salidas/generar`, cuerpo);
    expect(r.statusCode, r.body).toBe(200);
    expect(json(r)).toEqual({ creadas: 14, omitidas: 0 });
    const otra = await pedir('p', 'POST', `/tours/${t['id']}/salidas/generar`, cuerpo);
    expect(json(otra)).toEqual({ creadas: 0, omitidas: 14 });
    const l = await pedir('p', 'GET', `/tours/${t['id']}/salidas?desde=${desde}&hasta=${hasta}`);
    const filas = json(l) as unknown as any[];
    expect(filas).toHaveLength(14);
    expect(filas[0]).toMatchObject({ cupo: 6, ocupados: 0, reservas_activas: 0, activo: true, hora: '08:00' });
  });

  it('solo los días pedidos y defaults del tour', async () => {
    const t = await nuevoTour({ dias_semana: [1], horas_salida: ['09:00'], cupo_defecto: 4 });
    const desde = await hoyMas(40);
    const hasta = await hoyMas(40 + 13); // 14 días: dos lunes
    const r = await pedir('p', 'POST', `/tours/${t['id']}/salidas/generar`, { desde, hasta });
    expect(json(r)).toEqual({ creadas: 2, omitidas: 0 });
    const l = json(await pedir('p', 'GET', `/tours/${t['id']}/salidas?desde=${desde}&hasta=${hasta}`)) as unknown as any[];
    expect(l.map((s) => s['cupo'])).toEqual([4, 4]);
    for (const s of l) {
      const dow = (await env.dev.query(`select extract(isodow from $1::date)::int as d`, [s['fecha']])).rows[0].d;
      expect(dow).toBe(1);
    }
  });

  it('rango > 366 días, sin defaults, tour inexistente y rol guía', async () => {
    const t = await nuevoTour();
    const desde = await hoyMas(1);
    const largo = await pedir('p', 'POST', `/tours/${t['id']}/salidas/generar`, { desde, hasta: await hoyMas(367), dias_semana: [1], horas: ['08:00'], cupo: 3 });
    expect(largo.statusCode).toBe(400);
    expect(json(largo)['code']).toBe('GA_VALIDACION');
    const sinDef = await pedir('p', 'POST', `/tours/${t['id']}/salidas/generar`, { desde, hasta: desde });
    expect(sinDef.statusCode).toBe(400);
    const inv = await pedir('p', 'POST', `/tours/${randomUUID()}/salidas/generar`, { desde, hasta: desde, dias_semana: [1], horas: ['08:00'], cupo: 3 });
    expect(inv.statusCode).toBe(404);
    const g = await pedir('g', 'POST', `/tours/${t['id']}/salidas/generar`, { desde, hasta: desde, dias_semana: [1], horas: ['08:00'], cupo: 3 });
    expect(g.statusCode).toBe(403);
  });

  async function salidaConReservas(personas: number) {
    const e = await env.escenario({ cupo: 10, fecha: await hoyMas(20), horasCorte: 0 });
    await env.reservar(e.salidaId, personas, 'confirmada');
    return e;
  }

  it('el cupo no baja de lo ocupado (GA_CUPO_MENOR_A_OCUPADO) pero sí hasta lo ocupado', async () => {
    const e = await salidaConReservas(4);
    const mal = await pedir('p', 'PATCH', `/salidas/${e.salidaId}`, { cupo: 3 });
    expect(mal.statusCode).toBe(409);
    expect(json(mal)['code']).toBe('GA_CUPO_MENOR_A_OCUPADO');
    const ok = await pedir('p', 'PATCH', `/salidas/${e.salidaId}`, { cupo: 4 });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(json(ok)).toMatchObject({ cupo: 4, ocupados: 4 });
  });

  it('desactivar informa las reservas activas; hora duplicada es 409', async () => {
    const e = await salidaConReservas(2);
    const r = await pedir('p', 'PATCH', `/salidas/${e.salidaId}`, { activo: false });
    expect(r.statusCode).toBe(200);
    expect(json(r)).toMatchObject({ activo: false, reservas_activas: 1 });
    const fecha = (await env.dev.query(`select to_char(fecha,'YYYY-MM-DD') f from ga.salidas where id=$1`, [e.salidaId])).rows[0].f;
    const otra = (await env.dev.query(
      `insert into ga.salidas (tour_id, fecha, hora, cupo) values ($1,$2,'15:00',5) returning id`, [e.tourId, fecha])).rows[0].id;
    const dup = await pedir('p', 'PATCH', `/salidas/${otra}`, { hora: (await env.dev.query(`select to_char(hora,'HH24:MI') h from ga.salidas where id=$1`, [e.salidaId])).rows[0].h });
    expect(dup.statusCode).toBe(409);
    const cambio = await pedir('p', 'PATCH', `/salidas/${otra}`, { hora: '16:00' });
    expect(json(cambio)['hora']).toBe('16:00');
  });

  it('precio_q solo admin o dueño; vacío, desconocido y inexistente fallan', async () => {
    const e = await salidaConReservas(1);
    const p = await pedir('p', 'PATCH', `/salidas/${e.salidaId}`, { precio_q: 99 });
    expect(p.statusCode).toBe(403);
    const a = await pedir('a', 'PATCH', `/salidas/${e.salidaId}`, { precio_q: 99 });
    expect(a.statusCode).toBe(200);
    expect(json(a)['precio_q']).toBe(99);
    const quitar = await pedir('d', 'PATCH', `/salidas/${e.salidaId}`, { precio_q: null });
    expect(json(quitar)['precio_q']).toBeNull();
    expect((await pedir('p', 'PATCH', `/salidas/${e.salidaId}`, {})).statusCode).toBe(400);
    expect((await pedir('p', 'PATCH', `/salidas/${e.salidaId}`, { tour_id: randomUUID() })).statusCode).toBe(400);
    expect((await pedir('p', 'PATCH', `/salidas/${randomUUID()}`, { cupo: 3 })).statusCode).toBe(404);
  });
});
