import { randomUUID } from 'node:crypto';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PREFIJO_GLOBAL } from '../src/openapi';
import type { Rol } from '../src/plataforma/auth/decoradores';
import { USUARIOS_PANEL } from '../src/plataforma/auth/usuarios-panel.service';
import { VERIFICADOR_TOKEN } from '../src/plataforma/auth/verificador-token';
import { verificadorFalso } from './ayudas';
import { sql } from 'kysely';
import { DashboardRepo } from '../src/modulos/dashboard/dashboard.repo';
import { cargarConfig } from '../src/plataforma/config/config';
import { DbService } from '../src/plataforma/db/db.service';
import { Entorno, hayBaseLista, prepararSuite, URL_APP, URL_DEV } from './ayudas-db';

const env = new Entorno();
prepararSuite(env);

const roles: Record<string, Rol> = { 'dash-dueno': 'dueno', 'dash-admin': 'admin', 'dash-personal': 'personal', 'dash-guia': 'guia' };
let app: NestFastifyApplication | undefined;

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

const pedir = (url: string, sub?: string) =>
  app!.inject({ method: 'GET', url: `/${PREFIJO_GLOBAL}/panel/dashboard${url}`, headers: sub ? { authorization: `Bearer valido:${sub}` } : {} });
const mas = async (d: number) => (await env.dev.query(`select (ga.hoy_gt() + $1::int)::text as f`, [d])).rows[0].f as string;

describe('GET /panel/dashboard/ocupacion', () => {
  it('lista cupo, ocupados y porcentaje por salida dentro de la ventana', async () => {
    const { tourId, salidaId } = await env.escenario({ cupo: 8, fecha: await mas(3) });
    const lejos = await env.salida(tourId, 5, await mas(30));
    await env.reservar(salidaId, 2, 'confirmada');
    await env.reservar(salidaId, 1, 'pendiente');
    await env.reservar(salidaId, 4, 'cancelada'); // no ocupa
    const r = await pedir('/ocupacion?dias=14', 'dash-personal');
    expect(r.statusCode).toBe(200);
    const filas = r.json() as { salida_id: string; cupo: number; ocupados: number; porcentaje: number; unidad_cupo: string }[];
    const f = filas.find((x) => x.salida_id === salidaId)!;
    expect(f).toMatchObject({ cupo: 8, ocupados: 3, porcentaje: 37.5, unidad_cupo: 'personas' });
    expect(filas.find((x) => x.salida_id === lejos)).toBeUndefined();
    expect((await pedir('/ocupacion?dias=60', 'dash-admin')).json().some((x: { salida_id: string }) => x.salida_id === lejos)).toBe(true);
    expect((await pedir('/ocupacion', 'dash-dueno')).statusCode).toBe(200);
  });

  it('niega guia y anónimo; valida dias', async () => {
    expect((await pedir('/ocupacion', 'dash-guia')).statusCode).toBe(403);
    expect((await pedir('/ocupacion')).statusCode).toBe(401);
    expect((await pedir('/ocupacion?dias=0', 'dash-personal')).statusCode).toBe(400);
    expect((await pedir('/ocupacion?dias=999', 'dash-personal')).statusCode).toBe(400);
    expect((await pedir('/ocupacion?x=1', 'dash-personal')).statusCode).toBe(400);
  });
});

describe('GET /panel/dashboard/ventas', () => {
  it('personal y guia denegados', async () => {
    expect((await pedir('/ventas', 'dash-personal')).statusCode).toBe(403);
    expect((await pedir('/ventas', 'dash-guia')).statusCode).toBe(403);
    expect((await pedir('/ventas')).statusCode).toBe(401);
    expect((await pedir('/ventas?periodo=1d', 'dash-admin')).statusCode).toBe(400);
  });

  it('calcula ventas, cobrado neto (sin desconocido), por cobrar, anticipos, cortesías y cancelación', async (ctx) => {
    if (!(await hayBaseLista())) return ctx.skip();
    // Todo en una transacción REPEATABLE READ con triggers apagados (replica): otras suites que escriben en la misma
    // base no alteran el antes/después, y no queda nada que limpiar (siempre se revierte).
    const db = new DbService({ ...cargarConfig({ NODE_ENV: 'test' }), databaseUrl: URL_DEV });
    const repo = new DashboardRepo(db);
    class Revertir extends Error {}
    try {
      await db.kysely.transaction().setIsolationLevel('repeatable read').execute(async (tx) => {
        await sql`set local session_replication_role = replica`.execute(tx);
        const medir = async () => (await repo.ventas('todo', tx)) as unknown as Record<string, number>;
        const antes = await medir();
        const u = randomUUID();
        const t = (await sql<{ id: string }>`insert into ga.tours (slug, nombre, destino, precio_q) values (${'dash-' + u}, 'T', 'D', 100) returning id`.execute(tx)).rows[0]!.id;
        const s = (await sql<{ id: string }>`insert into ga.salidas (tour_id, fecha, cupo, hora) values (${t}, ga.hoy_gt() + 20, 50, '08:00') returning id`.execute(tx)).rows[0]!.id;
        const reserva = async (estado: string, personas: number) =>
          (await sql<{ id: string }>`
            insert into ga.reservaciones (codigo, salida_id, nombre, email, telefono, personas, precio_unitario_q, total_q, estado, expira_at, motivo_cancelacion)
            values (${'D' + u.slice(0, 11) + Math.random().toString(36).slice(2, 5)}, ${s}, 'Cliente Falso', ${`d-${randomUUID()}@prueba.test`}, '55550000', ${personas}, 100, ${personas * 100},
                    ${estado}, ${estado === 'cancelada' ? sql`now() - interval '1 day'` : null}, ${estado === 'cancelada' ? 'cliente_pidio' : null})
            returning id`.execute(tx)).rows[0]!.id;
        const pago = (r: string, tipo: string, metodo: string, monto: number) =>
          sql`insert into ga.pagos (reservacion_id, tipo, metodo, monto, monto_q, motivo, registrado_por)
              values (${r}, ${tipo}, ${metodo}, ${monto}, ${monto}, ${tipo === 'pago' ? null : 'prueba'}, 'sistema:pruebas')`.execute(tx);

        const pagada = await reserva('pagada', 2); // total 200
        await pago(pagada, 'pago', 'transferencia', 200);
        const parcial = await reserva('confirmada', 3); // total 300
        await pago(parcial, 'pago', 'efectivo_q', 100);
        await pago(parcial, 'pago', 'desconocido', 50); // no cuenta en caja
        await sql`update ga.reservaciones set pct_anticipo = 50, anticipo_q = 200 where id = ${parcial}`.execute(tx);
        await reserva('cancelada', 1);
        const cort = await reserva('pagada', 1);
        await sql`update ga.reservaciones set total_q = 0, subtotal_q = 0, descuento_q = 0, cortesia_motivo = 'prueba', cortesia_por = 'sistema:pruebas', cortesia_en = now() where id = ${cort}`.execute(tx);

        const d = await medir();
        const dif = (k: string) => Number(d[k]) - Number(antes[k]);
        expect(dif('ventas_n')).toBe(2); // pagada + parcial (la cortesía no es venta)
        expect(dif('ventas_q')).toBe(500);
        expect(dif('cobrado_neto_q')).toBe(300); // 200 + 100; el desconocido no cuenta
        expect(dif('por_cobrar_q')).toBe(150); // parcial: 300 - (100 + 50)
        expect(dif('anticipos_por_cobrar_q')).toBe(50); // anticipo 200 - pagado neto 150
        expect(dif('cortesias_n')).toBe(1);
        expect(d['periodo']).toBe('todo');

        // Reembolso y anulación restan del cobrado (la anulación de un desconocido no resta).
        await pago(parcial, 'reembolso', 'transferencia', 10);
        const anula = (await sql<{ id: string }>`select id from ga.pagos where reservacion_id = ${parcial} and metodo = 'desconocido'`.execute(tx)).rows[0]!.id;
        await sql`insert into ga.pagos (reservacion_id, tipo, anula_pago_id, metodo, monto, monto_q, motivo, registrado_por)
                  values (${parcial}, 'anulacion', ${anula}, 'desconocido', 50, 50, 'prueba', 'sistema:pruebas')`.execute(tx);
        const d2 = await medir();
        expect(Number(d2['cobrado_neto_q']) - Number(antes['cobrado_neto_q'])).toBe(290); // 300 - reembolso 10

        // Tasa de cancelación: 1 cancelada de (2 confirmada/pagada + 1 cancelada + 1 cortesía pagada) en la muestra propia.
        expect(typeof d2['tasa_cancelacion_pct']).toBe('number');
        throw new Revertir();
      });
    } catch (e) {
      if (!(e instanceof Revertir)) throw e;
    } finally {
      await db.onApplicationShutdown();
    }
  });

  it('acepta todos los periodos', async () => {
    for (const p of ['30d', '90d', '12m', 'todo']) {
      const r = await pedir(`/ventas?periodo=${p}`, 'dash-admin');
      expect(r.statusCode).toBe(200);
      expect(r.json().periodo).toBe(p);
    }
    expect((await pedir('/ventas', 'dash-dueno')).json().periodo).toBe('30d');
  });
});
