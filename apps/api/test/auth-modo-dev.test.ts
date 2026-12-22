import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PREFIJO_GLOBAL } from '../src/openapi';
import { USUARIOS_PANEL } from '../src/plataforma/auth/usuarios-panel.service';
import { CONFIG, cargarConfig } from '../src/plataforma/config/config';
import { DbService } from '../src/plataforma/db/db.service';
import { usuariosFalsos } from './ayudas';

const DB = 'postgres://ga_dev:ga_dev_clave_falsa@localhost:5432/ga_dev';

describe('cargarConfig: AUTH_MODO', () => {
  it('dev fuera de development no arranca (production y test)', () => {
    expect(() => cargarConfig({ NODE_ENV: 'production', AUTH_MODO: 'dev', DATABASE_URL: DB })).toThrow(/AUTH_MODO=dev/);
    expect(() => cargarConfig({ NODE_ENV: 'test', AUTH_MODO: 'dev' })).toThrow(/AUTH_MODO=dev/);
  });
  it('dev exige base local (localhost, 127.0.0.1, ::1)', () => {
    const remota = 'postgres://u:p@db.ejemplo.com:5432/ga';
    expect(() => cargarConfig({ NODE_ENV: 'development', AUTH_MODO: 'dev', DATABASE_URL: remota })).toThrow(/base local/);
    for (const h of ['localhost', '127.0.0.1', '[::1]']) {
      expect(cargarConfig({ NODE_ENV: 'development', AUTH_MODO: 'dev', DATABASE_URL: `postgres://u:p@${h}:5432/ga` }).authModo).toBe('dev');
    }
  });
  it('dev en development no exige COGNITO_*', () => {
    const c = cargarConfig({ NODE_ENV: 'development', AUTH_MODO: 'dev', DATABASE_URL: DB });
    expect(c.authModo).toBe('dev');
    expect(c.cognito).toBeUndefined();
  });
  it('cognito (por omisión) sigue exigiendo COGNITO_*', () => {
    expect(() => cargarConfig({ NODE_ENV: 'development', DATABASE_URL: DB })).toThrow(/COGNITO_/);
    expect(cargarConfig({ NODE_ENV: 'test' }).authModo).toBe('cognito');
  });
});

async function appCon(env: Record<string, string>) {
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONFIG).useValue(cargarConfig({ DATABASE_URL: DB, ...env }))
    .overrideProvider(USUARIOS_PANEL).useValue(usuariosFalsos({ 'dev-admin': 'admin' }))
    .overrideProvider(DbService).useValue({ comprobarConexion: async () => undefined })
    .compile();
  const app = modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.setGlobalPrefix(PREFIJO_GLOBAL);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

describe('verificador de desarrollo', () => {
  let app: NestFastifyApplication | undefined;
  afterEach(async () => { await app?.close(); app = undefined; });
  const yo = (a: NestFastifyApplication, token: string) =>
    a.inject({ method: 'GET', url: `${PREFIJO_GLOBAL}/yo`, headers: { authorization: `Bearer ${token}` } });

  it('modo dev: dev.dev-admin entra con rol admin; inexistente 403; sub mal formado 401', async () => {
    app = await appCon({ NODE_ENV: 'development', AUTH_MODO: 'dev' });
    const ok = await yo(app, 'dev.dev-admin');
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ sub: 'dev-admin', rol: 'admin' });
    expect((await yo(app, 'dev.dev-inexistente')).statusCode).toBe(403);
    expect((await yo(app, 'dev.Mayus')).statusCode).toBe(401);
    expect((await yo(app, 'dev.admin')).statusCode).toBe(401); // sin prefijo dev-
    expect((await yo(app, 'dev.dev-' + 'a'.repeat(61))).statusCode).toBe(401);
    expect((await yo(app, 'dev.')).statusCode).toBe(401);
    expect((await yo(app, 'dev.' + 'a'.repeat(65))).statusCode).toBe(401);
  });

  it('modo cognito: dev.x se rechaza con 401', async () => {
    app = await appCon({ NODE_ENV: 'test' });
    expect((await yo(app, 'dev.dev-admin')).statusCode).toBe(401);
  });
});
