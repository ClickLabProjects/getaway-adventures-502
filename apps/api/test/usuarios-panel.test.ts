import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cargarConfig } from '../src/plataforma/config/config';
import { DbService } from '../src/plataforma/db/db.service';
import { UsuariosPanelDb } from '../src/plataforma/auth/usuarios-panel.service';
import { hayBaseLista, URL_APP, URL_DEV } from './ayudas-db';

describe('UsuariosPanelDb (Postgres local)', () => {
  const dev = new Pool({ connectionString: URL_DEV });
  const db = new DbService({ ...cargarConfig({ NODE_ENV: 'test' }), databaseUrl: URL_APP });
  const servicio = new UsuariosPanelDb(db);
  let lista = false;
  const subs = ['t-activo-up', 't-inactivo-up'];

  beforeAll(async () => {
    lista = await hayBaseLista();
    if (!lista) return;
    await dev.query('delete from ga.usuarios_panel where cognito_sub = any($1)', [subs]);
    await dev.query(
      `insert into ga.usuarios_panel(cognito_sub, email, rol, activo) values
       ('t-activo-up','activo-up@prueba.test','admin',true), ('t-inactivo-up','inactivo-up@prueba.test','admin',false)`,
    );
  });
  afterAll(async () => {
    if (lista) await dev.query('delete from ga.usuarios_panel where cognito_sub = any($1)', [subs]);
    await dev.end();
    await db.onApplicationShutdown();
  });

  it('activo -> su rol; inactivo o inexistente -> null (403 en la guarda)', async (ctx) => {
    if (!lista) return ctx.skip();
    expect(await servicio.rolDe('t-activo-up')).toBe('admin');
    expect(await servicio.rolDe('t-inactivo-up')).toBeNull();
    expect(await servicio.rolDe('no-existe')).toBeNull();
  });

  it('la desactivación surte efecto de inmediato', async (ctx) => {
    if (!lista) return ctx.skip();
    await dev.query("update ga.usuarios_panel set activo = false where cognito_sub = 't-activo-up'");
    expect(await servicio.rolDe('t-activo-up')).toBeNull();
  });
});
