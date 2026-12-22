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

const U = `/${PREFIJO_GLOBAL}/panel/promociones`;
function pedir(rol: string, method: 'GET' | 'POST' | 'PATCH', url = '', payload?: unknown) {
  return app!.inject({ method, url: `${U}${url}`, payload: payload as never, headers: { authorization: `Bearer valido:${rol}` } });
}
const json = (r: { body: string }) => JSON.parse(r.body) as Record<string, any>;
const codigo = () => `PP${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;

async function nueva(extra: Record<string, unknown> = {}) {
  const r = await pedir('a', 'POST', '', { titulo: 'Promo PP', descuento_pct: 10, aplica_todos: true, codigo: codigo(), ...extra });
  expect(r.statusCode, r.body).toBe(201);
  const p = json(r);
  env.registrarPromo(p['id']);
  return p;
}

describe('panel-promociones', () => {
  it('sin token 401; guía denegado', async () => {
    expect((await app!.inject({ method: 'GET', url: U })).statusCode).toBe(401);
    expect((await pedir('g', 'GET')).statusCode).toBe(403);
    expect((await pedir('g', 'GET', `/${randomUUID()}`)).statusCode).toBe(403);
  });

  it('admin crea; personal lista y ve detalle; personal no crea ni edita', async () => {
    const p = await nueva({ titulo_en: 'Promo EN' });
    expect(p).toMatchObject({ descuento_pct: 10, aplica_todos: true, activo: true, titulo_en: 'Promo EN' });
    const lista = json(await pedir('p', 'GET')) as unknown as any[];
    expect(lista.some((x) => x['id'] === p['id'])).toBe(true);
    expect(json(await pedir('p', 'GET', `/${p['id']}`))['codigo']).toBe(p['codigo']);
    expect((await pedir('p', 'GET', `/${randomUUID()}`)).statusCode).toBe(404);
    expect((await pedir('p', 'POST', '', { titulo: 'x1', descuento_pct: 1, aplica_todos: true })).statusCode).toBe(403);
    expect((await pedir('p', 'PATCH', `/${p['id']}`, { activo: false })).statusCode).toBe(403);
  });

  it('el código se normaliza a mayúsculas y no se repite', async () => {
    const c = codigo();
    const p = await nueva({ codigo: c.toLowerCase() });
    expect(p['codigo']).toBe(c);
    const dup = await pedir('a', 'POST', '', { titulo: 'Otra', descuento_pct: 5, aplica_todos: true, codigo: c });
    expect(dup.statusCode).toBe(409);
    expect(json(dup)['code']).toBe('GA_DUPLICADO');
  });

  it('zod estricto y alcance obligatorio si está activa', async () => {
    const raro = await pedir('a', 'POST', '', { titulo: 'Promo', descuento_pct: 5, aplica_todos: true, extra: 1 });
    expect(raro.statusCode).toBe(400);
    expect(json(raro)['code']).toBe('GA_VALIDACION');
    const sinAlcance = await pedir('a', 'POST', '', { titulo: 'Promo', descuento_pct: 5, codigo: codigo() });
    expect(sinAlcance.statusCode).toBe(422);
    expect((await pedir('a', 'PATCH', `/${randomUUID()}`, {})).statusCode).toBe(400);
  });

  it('tope de descuento (GA005) al crear y al editar; inactiva puede superarlo', async () => {
    const tope = Number((await env.dev.query(`select ga.config_int('pct_max_descuento_codigo') as t`)).rows[0].t);
    const alto = await pedir('a', 'POST', '', { titulo: 'Alta', descuento_pct: tope + 1, aplica_todos: true, codigo: codigo() });
    expect(alto.statusCode).toBe(422);
    expect(json(alto)['code']).toBe('GA_DESCUENTO_EXCEDE_TOPE');
    const p = await nueva();
    const edit = await pedir('d', 'PATCH', `/${p['id']}`, { descuento_pct: tope + 1 });
    expect(edit.statusCode).toBe(422);
    expect(json(edit)['code']).toBe('GA_DESCUENTO_EXCEDE_TOPE');
    const ok = await pedir('d', 'PATCH', `/${p['id']}`, { descuento_pct: tope });
    expect(json(ok)['descuento_pct']).toBe(tope);
  });

  it('baja lógica con activo=false y edición de vigencia', async () => {
    const p = await nueva({ desde: '2030-01-01', hasta: '2030-12-31' });
    expect(p).toMatchObject({ desde: '2030-01-01', hasta: '2030-12-31' });
    const r = await pedir('a', 'PATCH', `/${p['id']}`, { activo: false, hasta: '2030-06-30' });
    expect(r.statusCode, r.body).toBe(200);
    expect(json(r)).toMatchObject({ activo: false, hasta: '2030-06-30' });
    const mal = await pedir('a', 'PATCH', `/${p['id']}`, { desde: '2031-01-01' });
    expect(mal.statusCode).toBe(422); // hasta < desde
    expect((await pedir('a', 'PATCH', `/${randomUUID()}`, { activo: false })).statusCode).toBe(404);
  });
});
