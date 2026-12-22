import { afterEach, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { cargarConfig } from '../src/plataforma/config/config';
import { registrarCors } from '../src/plataforma/http/cors';
import { PREFIJO_GLOBAL } from '../src/openapi';
import { crearApp } from './ayudas';
import { Test } from '@nestjs/testing';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { DbService } from '../src/plataforma/db/db.service';

const PERMITIDO = 'https://clicklabprojects.github.io';
let app: NestFastifyApplication | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function conCors(origenes: string[]) {
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DbService).useValue({ comprobarConexion: async () => undefined })
    .compile();
  const a = modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  a.setGlobalPrefix(PREFIJO_GLOBAL);
  await registrarCors(a, origenes);
  await a.init();
  await a.getHttpAdapter().getInstance().ready();
  return a;
}
const salud = (a: NestFastifyApplication, origin: string) =>
  a.inject({ method: 'GET', url: `/${PREFIJO_GLOBAL}/salud`, headers: { origin } });

describe('CORS_ORIGENES', () => {
  it('origen permitido recibe access-control-allow-origin, sin credenciales', async () => {
    app = await conCors([PERMITIDO]);
    const r = await salud(app, PERMITIDO);
    expect(r.headers['access-control-allow-origin']).toBe(PERMITIDO);
    expect(r.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('otro origen no recibe la cabecera', async () => {
    app = await conCors([PERMITIDO]);
    expect((await salud(app, 'https://malo.example')).headers['access-control-allow-origin']).toBeUndefined();
  });

  it('preflight: métodos y cabeceras permitidos', async () => {
    app = await conCors([PERMITIDO]);
    const r = await app.inject({
      method: 'OPTIONS', url: `/${PREFIJO_GLOBAL}/panel/tours/x`,
      headers: { origin: PERMITIDO, 'access-control-request-method': 'PATCH', 'access-control-request-headers': 'authorization,if-match,content-type' },
    });
    expect(r.headers['access-control-allow-origin']).toBe(PERMITIDO);
    expect(r.headers['access-control-allow-methods']).toBe('GET, POST, PATCH');
    expect(String(r.headers['access-control-allow-headers']).toLowerCase()).toContain('if-match');
    expect(String(r.headers['access-control-allow-headers']).toLowerCase()).toContain('idempotency-key');
  });

  it('expone ETag, Retry-After y Content-Disposition', async () => {
    app = await conCors([PERMITIDO]);
    const r = await salud(app, PERMITIDO);
    const expuestas = String(r.headers['access-control-expose-headers']).toLowerCase();
    for (const h of ['etag', 'retry-after', 'content-disposition']) expect(expuestas).toContain(h);
  });

  it('sin orígenes configurados no hay cabeceras CORS', async () => {
    app = await crearApp();
    const r = await salud(app, PERMITIDO);
    expect(r.headers['access-control-allow-origin']).toBeUndefined();
    app = await conCors([]);
    expect((await salud(app, PERMITIDO)).headers['access-control-allow-origin']).toBeUndefined();
  });

  it('la configuración vacía da lista vacía y rechaza "*", rutas, comodines y http en producción', () => {
    expect(cargarConfig({ NODE_ENV: 'test' }).corsOrigenes).toEqual([]);
    expect(cargarConfig({ NODE_ENV: 'test', CORS_ORIGENES: `${PERMITIDO}, http://localhost:5173` }).corsOrigenes)
      .toEqual([PERMITIDO, 'http://localhost:5173']);
    for (const malo of ['*', `${PERMITIDO}/`, `${PERMITIDO}/ruta`, 'https://*.github.io', 'clicklabprojects.github.io', 'null']) {
      expect(() => cargarConfig({ NODE_ENV: 'test', CORS_ORIGENES: malo }), malo).toThrow(/CORS_ORIGENES/);
    }
    const prod = { NODE_ENV: 'production', DATABASE_URL: 'postgres://u:p@h/d?sslmode=verify-full', TURNSTILE_SECRET: 's', TURNSTILE_HOSTNAMES: 'x.com', IMAGENES_HOSTS_PERMITIDOS: 'cdn.x.com',
      COGNITO_USER_POOL_ID: 'a', COGNITO_CLIENT_ID: 'b', COGNITO_REGION: 'c' };
    expect(() => cargarConfig({ ...prod, CORS_ORIGENES: 'http://localhost:5173' })).toThrow(/CORS_ORIGENES/);
    expect(cargarConfig({ ...prod, CORS_ORIGENES: PERMITIDO }).corsOrigenes).toEqual([PERMITIDO]);
  });
});
