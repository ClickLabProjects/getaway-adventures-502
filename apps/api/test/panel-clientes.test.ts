import { randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PREFIJO_GLOBAL } from '../src/openapi';
import type { Rol } from '../src/plataforma/auth/decoradores';
import { USUARIOS_PANEL } from '../src/plataforma/auth/usuarios-panel.service';
import { VERIFICADOR_TOKEN } from '../src/plataforma/auth/verificador-token';
import { celdaCsv } from '../src/modulos/clientes/clientes.service';
import { conDuenosActivos } from './dueno-prueba';
import { verificadorFalso } from './ayudas';
import { Entorno, hayBaseLista, prepararSuite, URL_APP } from './ayudas-db';

// Rutas de clientes contra la base local como ga_app (se omite si no hay base migrada).
const env = new Entorno();
prepararSuite(env);

const roles: Record<string, Rol> = { 'cli-dueno-x': 'dueno', 'cli-admin': 'admin', 'cli-personal': 'personal', 'cli-guia': 'guia' };
let app: NestFastifyApplication | undefined;
const subsDueno: string[] = [];

beforeAll(async () => {
  if (!(await hayBaseLista())) return;
  process.env['DATABASE_URL'] = URL_APP;
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(VERIFICADOR_TOKEN).useValue(verificadorFalso)
    .overrideProvider(USUARIOS_PANEL).useValue({ rolDe: async (s: string) => roles[s] ?? null })
    .compile();
  app = modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.setGlobalPrefix(PREFIJO_GLOBAL);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
});
afterAll(async () => {
  await app?.close();
});

const pedir = (method: 'GET' | 'POST', url: string, sub?: string, payload?: unknown) =>
  app!.inject({
    method, url: `/${PREFIJO_GLOBAL}/panel/clientes${url}`.replace('//', '/'),
    headers: sub ? { authorization: `Bearer valido:${sub}` } : {}, payload: payload as object | undefined,
  });

/** Dueño real y activo en la base (la función de anonimizar lo exige). */
async function conDueno<T>(fn: (sub: string) => Promise<T>): Promise<T> {
  return conDuenosActivos(env.dev, 1, async ([sub]) => {
    roles[sub!] = 'dueno';
    subsDueno.push(sub!);
    try {
      return await fn(sub!);
    } finally {
      delete roles[sub!];
    }
  });
}
const fechaFutura = async () => (await env.dev.query(`select (ga.hoy_gt() + 40)::text as f`)).rows[0].f as string;

describe('GET /panel/clientes', () => {
  it('personal lista y filtra; guia y anónimo no pasan', async () => {
    const { salidaId } = await env.escenario({ fecha: await fechaFutura() });
    const e = env.email('lis');
    await env.reservar(salidaId, 2, 'confirmada', { email: e, acepta_promos: true });
    const r = await pedir('GET', `?q=${encodeURIComponent(e)}`, 'cli-personal');
    expect(r.statusCode).toBe(200);
    const { items, siguiente_cursor } = r.json();
    expect(siguiente_cursor).toBeNull();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ email: e.toLowerCase(), reservas: 1, reservas_activas: 1, viajeros: 2, acepta_promos: true, total_q: 200 });
    expect((await pedir('GET', `?q=${encodeURIComponent(e)}&acepta=false`, 'cli-personal')).json().items).toHaveLength(0);
    expect((await pedir('GET', `?q=${encodeURIComponent(e)}&segmento=activos`, 'cli-admin')).json().items).toHaveLength(1);
    expect((await pedir('GET', `?q=${encodeURIComponent(e)}&segmento=inactivos`, 'cli-admin')).json().items).toHaveLength(0);
    expect((await pedir('GET', `?q=${encodeURIComponent(e)}&segmento=recurrentes`, 'cli-admin')).json().items).toHaveLength(0);
    expect((await pedir('GET', '', 'cli-guia')).statusCode).toBe(403);
    expect((await pedir('GET', '')).statusCode).toBe(401);
  });

  it('pagina con cursor sin repetir ni saltar, y rechaza cursor o parámetros inválidos', async () => {
    const { salidaId } = await env.escenario({ cupo: 20, fecha: await fechaFutura() });
    const pref = `pag${randomUUID().slice(0, 8)}`;
    const emails = [env.email(pref), env.email(pref), env.email(pref)].map((x) => x.toLowerCase());
    for (const e of emails) await env.reservar(salidaId, 1, 'confirmada', { email: e });
    const p1 = (await pedir('GET', `?q=${pref}&limite=2`, 'cli-personal')).json();
    expect(p1.items).toHaveLength(2);
    expect(p1.siguiente_cursor).toBeTruthy();
    const p2 = (await pedir('GET', `?q=${pref}&limite=2&cursor=${p1.siguiente_cursor}`, 'cli-personal')).json();
    expect(p2.items).toHaveLength(1);
    expect(p2.siguiente_cursor).toBeNull();
    expect([...p1.items, ...p2.items].map((i: { email: string }) => i.email).sort()).toEqual([...emails].sort());
    expect((await pedir('GET', '?cursor=basura', 'cli-personal')).json().code).toBe('GA_VALIDACION');
    expect((await pedir('GET', '?segmento=otro', 'cli-personal')).statusCode).toBe(400);
    expect((await pedir('GET', '?desconocido=1', 'cli-personal')).statusCode).toBe(400);
  });
});

describe('POST /panel/clientes/consentimiento', () => {
  it('registra con origen panel y cambia el estado del cliente; cliente inexistente = 404', async () => {
    const { salidaId } = await env.escenario({ fecha: await fechaFutura() });
    const e = env.email('con');
    await env.reservar(salidaId, 1, 'confirmada', { email: e, acepta_promos: false });
    const r = await pedir('POST', '/consentimiento', 'cli-personal', { email: e, acepta: true });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ acepta: true });
    const fila = await env.dev.query(`select origen, acepta from ga.consentimientos where lower(email) = $1`, [e.toLowerCase()]);
    expect(fila.rows).toEqual([{ origen: 'panel', acepta: true }]);
    expect((await pedir('GET', `?q=${encodeURIComponent(e)}`, 'cli-personal')).json().items[0].acepta_promos).toBe(true);
    await pedir('POST', '/consentimiento', 'cli-admin', { email: e, acepta: false });
    expect((await pedir('GET', `?q=${encodeURIComponent(e)}`, 'cli-personal')).json().items[0].acepta_promos).toBe(false);
    expect((await pedir('POST', '/consentimiento', 'cli-personal', { email: `nadie-${randomUUID()}@prueba.test`, acepta: true })).json().code).toBe('GA_NO_ENCONTRADO');
    expect((await pedir('POST', '/consentimiento', 'cli-personal', { email: e, acepta: true, extra: 1 })).statusCode).toBe(400);
    expect((await pedir('POST', '/consentimiento', 'cli-guia', { email: e, acepta: true })).statusCode).toBe(403);
  });
});

describe('POST /panel/clientes/anonimizar', () => {
  it('solo el dueño; GA014 con reserva futura activa; luego anonimiza y audita sin correo', async () => {
    const { salidaId } = await env.escenario({ fecha: await fechaFutura() });
    const e = env.email('anon');
    const id = await env.reservar(salidaId, 1, 'confirmada', { email: e });
    for (const s of ['cli-admin', 'cli-personal', 'cli-guia']) {
      expect((await pedir('POST', '/anonimizar', s, { email: e })).statusCode).toBe(403);
    }
    await conDueno(async (sub) => {
      const r = await pedir('POST', '/anonimizar', sub, { email: e });
      expect(r.statusCode).toBe(409);
      expect(r.json().code).toBe('GA_RESERVA_FUTURA_ACTIVA');
      // Con la reserva cancelada ya no hay nada futuro activo.
      await env.dev.query(`update ga.reservaciones set estado = 'cancelada', motivo_cancelacion = 'cliente_pidio' where id = $1`, [id]);
      const ok = await pedir('POST', '/anonimizar', sub, { email: e });
      expect(ok.statusCode).toBe(200);
      expect(ok.json()).toEqual({ reservaciones_anonimizadas: 1 });
      const fila = (await env.dev.query(`select nombre, telefono, email from ga.reservaciones where id = $1`, [id])).rows[0];
      expect(fila.nombre).toBe('Anonimizado');
      expect(fila.email).not.toBe(e.toLowerCase());
      expect((await pedir('GET', `?q=${encodeURIComponent(e)}`, 'cli-personal')).json().items).toHaveLength(0);
      const aud = await env.dev.query(`select cambios::text as c from ga.auditoria where actor = $1 and accion = 'anonimizar'`, [`panel:${sub}`]);
      expect(aud.rows).toHaveLength(1);
      expect(aud.rows[0].c).not.toContain('@');
    });
    expect((await pedir('POST', '/anonimizar', 'cli-personal', { email: 'no-es-correo' })).statusCode).toBe(403);
  });

  it('valida el cuerpo', async () => {
    await conDueno(async (sub) => {
      expect((await pedir('POST', '/anonimizar', sub, { email: 'no-es-correo' })).json().code).toBe('GA_VALIDACION');
      expect((await pedir('POST', '/anonimizar', sub, { email: 'a@b.co', otro: 1 })).statusCode).toBe(400);
    });
  });
});

describe('GET /panel/clientes/export.csv', () => {
  it('personal y guia denegados; admin recibe CSV con celdas escapadas y se audita sin correos', async () => {
    const { salidaId } = await env.escenario({ fecha: await fechaFutura() });
    const e = env.email('csv');
    const id = await env.reservar(salidaId, 1, 'confirmada', { email: e });
    await env.dev.query(`update ga.reservaciones set nombre = $2 where id = $1`, [id, '=2+2, "x"']);
    expect((await pedir('GET', '/export.csv', 'cli-personal')).statusCode).toBe(403);
    expect((await pedir('GET', '/export.csv', 'cli-guia')).statusCode).toBe(403);
    expect((await pedir('GET', '/export.csv')).statusCode).toBe(401);

    const antes = Number((await env.dev.query(`select count(*) n from ga.auditoria where accion = 'exportar' and actor = 'panel:cli-admin'`)).rows[0].n);
    const r = await pedir('GET', '/export.csv', 'cli-admin');
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('text/csv');
    expect(r.headers['content-disposition']).toContain('attachment');
    expect(r.body).toContain(`${e.toLowerCase()},"'=2+2, ""x"""`);
    expect(r.body.split('\r\n')[0]).toContain('email,nombre,telefono');
    const aud = await env.dev.query(`select cambios::text as c from ga.auditoria where accion = 'exportar' and actor = 'panel:cli-admin' order by creado_en desc`);
    expect(aud.rows.length).toBe(antes + 1);
    expect(aud.rows[0].c).not.toContain('@');
    await env.dev.query(`delete from ga.auditoria where actor = 'panel:cli-admin' and accion = 'exportar'`);
    expect((await pedir('GET', '/export.csv', 'cli-dueno-x')).statusCode).toBe(200);
    await env.dev.query(`delete from ga.auditoria where actor = 'panel:cli-dueno-x' and accion = 'exportar'`);
  });

  it('celdaCsv neutraliza fórmulas y cita lo necesario', () => {
    for (const f of ['=1+1', '+1', '-1', '@x', '\tx']) expect(celdaCsv(f)).toBe(`'${f}`);
    expect(celdaCsv('a,b')).toBe('"a,b"');
    expect(celdaCsv('di "hola"')).toBe('"di ""hola"""');
    expect(celdaCsv('\rx')).toBe("\"'\rx\"");
    expect(celdaCsv(null)).toBe('');
    expect(celdaCsv('normal')).toBe('normal');
  });
});
