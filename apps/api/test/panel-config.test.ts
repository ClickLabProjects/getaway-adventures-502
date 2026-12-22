import { randomUUID } from 'node:crypto';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PREFIJO_GLOBAL } from '../src/openapi';
import type { Rol } from '../src/plataforma/auth/decoradores';
import { USUARIOS_PANEL } from '../src/plataforma/auth/usuarios-panel.service';
import { VERIFICADOR_TOKEN } from '../src/plataforma/auth/verificador-token';
import { conDuenosActivos } from './dueno-prueba';
import { verificadorFalso } from './ayudas';
import { hayBaseLista, URL_APP, URL_DEV } from './ayudas-db';

const dev = new Pool({ connectionString: URL_DEV, max: 3 });
const roles: Record<string, Rol> = { 'cfg-admin': 'admin', 'cfg-personal': 'personal', 'cfg-guia': 'guia' };
let app: NestFastifyApplication | undefined;
let lista = false;

beforeAll(async () => {
  lista = await hayBaseLista();
  if (!lista) return;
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
  await dev.end();
});

const pedir = (method: 'GET' | 'POST', url: string, sub?: string) =>
  app!.inject({ method, url: `/${PREFIJO_GLOBAL}/panel${url}`, headers: sub ? { authorization: `Bearer valido:${sub}` } : {} });

/** Crea dueños reales y activos (la API los lee de la base). */
async function conDuenos<T>(fn: (a: string, b: string) => Promise<T>): Promise<T> {
  return conDuenosActivos(dev, 2, async ([a, b]) => {
    roles[a!] = 'dueno';
    roles[b!] = 'dueno';
    try {
      return await fn(a!, b!);
    } finally {
      delete roles[a!];
      delete roles[b!];
    }
  });
}

describe('GET /panel/configuracion e historial', () => {
  it('admin y dueño leen; personal, guia y anónimo no', async (ctx) => {
    if (!lista) return ctx.skip();
    await conDuenos(async (a) => {
      for (const sub of ['cfg-admin', a]) {
        const r = await pedir('GET', '/configuracion', sub);
        expect(r.statusCode).toBe(200);
        const filas = r.json() as { clave: string; valor: unknown; descripcion: string; pendiente_confirmar: boolean }[];
        const f = filas.find((x) => x.clave === 'horas_vencimiento_pendiente')!;
        expect(Object.keys(f).sort()).toEqual(['actualizado_en', 'clave', 'descripcion', 'pendiente_confirmar', 'valor']);
        expect((await pedir('GET', '/configuracion/historial', sub)).statusCode).toBe(200);
      }
    });
    for (const ruta of ['/configuracion', '/configuracion/historial']) {
      expect((await pedir('GET', ruta, 'cfg-personal')).statusCode).toBe(403);
      expect((await pedir('GET', ruta, 'cfg-guia')).statusCode).toBe(403);
      expect((await pedir('GET', ruta)).statusCode).toBe(401);
    }
  });

  it('el historial trae los cambios, el más reciente primero', async (ctx) => {
    if (!lista) return ctx.skip();
    const clave = `prueba-${randomUUID()}`;
    await dev.query(
      `insert into ga.configuracion_historial (clave, valor_anterior, valor_nuevo, cambiado_por, cambiado_en)
       values ($1, '1', '2', 'sistema:pruebas', now() + interval '1 day'), ($1, '0', '1', 'sistema:pruebas', now() + interval '1 day' - interval '1 minute')`,
      [clave],
    );
    try {
      const filas = (await pedir('GET', '/configuracion/historial', 'cfg-admin')).json() as { clave: string; valor_nuevo: unknown }[];
      expect(filas.filter((x) => x.clave === clave).map((x) => x.valor_nuevo)).toEqual([2, 1]);
    } finally {
      await dev.query('delete from ga.configuracion_historial where clave = $1', [clave]);
    }
  });
});

describe('usuarios del panel', () => {
  it('solo el dueño lista; sin campos fuera del DTO', async (ctx) => {
    if (!lista) return ctx.skip();
    await conDuenos(async (a, b) => {
      const r = await pedir('GET', '/usuarios', a);
      expect(r.statusCode).toBe(200);
      const filas = r.json() as Record<string, unknown>[];
      const fa = filas.find((x) => x['sub'] === a)!;
      expect(Object.keys(fa).sort()).toEqual(['activo', 'creado_en', 'email', 'rol', 'sub']);
      expect(filas.some((x) => x['sub'] === b)).toBe(true);
    });
    for (const s of ['cfg-admin', 'cfg-personal', 'cfg-guia']) expect((await pedir('GET', '/usuarios', s)).statusCode).toBe(403);
    expect((await pedir('GET', '/usuarios')).statusCode).toBe(401);
  });

  it('desactiva con auditoría; el último dueño activo no se puede desactivar (GA013)', async (ctx) => {
    if (!lista) return ctx.skip();
    // Los dueños del seed local (dev-dueno, etc.) cuentan como dueños activos: se apartan durante la prueba.
    const previos = (await dev.query(`select cognito_sub from ga.usuarios_panel where rol = 'dueno' and activo and cognito_sub like 'dev-%'`)).rows.map((x) => x.cognito_sub as string);
    const fijar = async (activo: boolean) => {
      if (previos.length === 0) return;
      const c = await dev.connect();
      try {
        await c.query('begin');
        await c.query('set local session_replication_role = replica');
        await c.query('update ga.usuarios_panel set activo = $1 where cognito_sub = any($2)', [activo, previos]);
        await c.query('commit');
      } finally { c.release(); }
    };
    await fijar(false);
    try {
    await conDuenos(async (a, b) => {
      for (const s of ['cfg-admin', 'cfg-personal', 'cfg-guia']) {
        expect((await pedir('POST', `/usuarios/${b}/desactivar`, s)).statusCode).toBe(403);
      }
      const r = await pedir('POST', `/usuarios/${b}/desactivar`, a);
      expect(r.statusCode).toBe(200);
      expect(r.json()).toMatchObject({ sub: b, activo: false });
      const aud = await dev.query(
        `select actor, accion, cambios::text as c from ga.auditoria where entidad = 'usuario_panel' and entidad_id = $1 and accion = 'desactivar'`, [b]);
      expect(aud.rows).toHaveLength(1);
      expect(aud.rows[0].actor).toBe(`panel:${a}`);
      expect(aud.rows[0].c).not.toContain('@');
      // b ya no entra (la guarda real lo lee de la base); a es ahora el único dueño activo.
      const ultimo = await pedir('POST', `/usuarios/${a}/desactivar`, a);
      expect(ultimo.statusCode).toBe(409);
      expect(ultimo.json().code).toBe('GA_ULTIMO_DUENO');
      const sigue = await dev.query('select activo from ga.usuarios_panel where cognito_sub = $1', [a]);
      expect(sigue.rows[0].activo).toBe(true);
      expect((await pedir('POST', `/usuarios/no-existe-${randomUUID()}/desactivar`, a)).json().code).toBe('GA_NO_ENCONTRADO');
    });
    } finally { await fijar(true); }
  });
});
