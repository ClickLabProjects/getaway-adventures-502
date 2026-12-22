import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PREFIJO_GLOBAL } from '../src/openapi';
import type { Rol } from '../src/plataforma/auth/decoradores';
import { USUARIOS_PANEL } from '../src/plataforma/auth/usuarios-panel.service';
import { VERIFICADOR_TOKEN } from '../src/plataforma/auth/verificador-token';
import { celdaCsv } from '../src/plataforma/csv';
import { borrarUsuariosPanel } from './dueno-prueba';
import { Entorno, hayBaseLista, prepararSuite, URL_APP, URL_DEV } from './ayudas-db';
import { usuariosFalsos, verificadorFalso } from './ayudas';

// Integración de /panel/reservas contra la base local como ga_app (se omite si no hay base migrada).
Logger.overrideLogger(false);
const env = new Entorno();
prepararSuite(env);

const sufijo = randomUUID().slice(0, 8);
const SUB = {
  dueno: `t-dueno-pr-${sufijo}`,
  admin: `t-admin-pr-${sufijo}`,
  personal: `t-personal-pr-${sufijo}`,
  guia: `t-guia-pr-${sufijo}`,
};
const ROLES: Record<string, Rol> = {
  [SUB.dueno]: 'dueno', [SUB.admin]: 'admin', [SUB.personal]: 'personal', [SUB.guia]: 'guia',
};
type Quien = keyof typeof SUB;

let app: NestFastifyApplication | undefined;
beforeAll(async () => {
  if (!(await hayBaseLista())) return;
  process.env['DATABASE_URL'] = URL_APP;
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(VERIFICADOR_TOKEN).useValue(verificadorFalso)
    .overrideProvider(USUARIOS_PANEL).useValue(usuariosFalsos(ROLES))
    .compile();
  app = modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.setGlobalPrefix(PREFIJO_GLOBAL);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
});
afterAll(async () => {
  await app?.close();
  // La limpieza usa su propio pool: el de `env` lo cierra prepararSuite.
  const { Pool } = await import('pg');
  const dev = new Pool({ connectionString: URL_DEV });
  await dev.query(`delete from ga.auditoria where actor = any($1)`, [[`panel:${SUB.admin}`]]).catch(() => undefined);
  await dev.end();
});

const url = (ruta: string) => `/${PREFIJO_GLOBAL}/panel${ruta}`;
function pedir(quien: Quien | null, metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown, cabeceras: Record<string, string> = {}) {
  const headers: Record<string, string> = { ...cabeceras };
  if (quien) headers['authorization'] = `Bearer valido:${SUB[quien]}`;
  return app!.inject({ method: metodo, url: url(ruta), headers, ...(cuerpo !== undefined ? { payload: cuerpo as object } : {}) });
}
const get = (q: Quien | null, ruta: string) => pedir(q, 'GET', ruta);
const post = (q: Quien | null, ruta: string, cuerpo: unknown = {}, key?: string) =>
  pedir(q, 'POST', ruta, cuerpo, key === undefined ? {} : { 'idempotency-key': key });

/** Tour con salida futura (hoy + dias), anticipo del 50 % y precio de Q100 por persona. */
async function escenario(opts: { cupo?: number; dias?: number; acompanante?: number } = {}) {
  const e = await env.escenario({ cupo: opts.cupo ?? 10, horasCorte: 0 });
  await env.dev.query(`update ga.salidas set fecha = ga.hoy_gt() + $2::int where id = $1`, [e.salidaId, opts.dias ?? 10]);
  await env.dev.query(`update ga.tours set pct_anticipo = 50, precio_acompanante_q = $2, unidad_cupo = case when $2::numeric is null then 'personas' else 'vehiculos' end where id = $1`, [e.tourId, opts.acompanante ?? null]);
  return e;
}
const cuerpoBase = (salidaId: string, extra: Record<string, unknown> = {}) => ({
  salida_id: salidaId, nombre: 'Cliente Falso', email: env.email('pr'), telefono: '5555-0000', personas: 2,
  idioma: 'es', origen: 'whatsapp', ...extra,
});
async function crear(salidaId: string, extra: Record<string, unknown> = {}, quien: Quien = 'personal') {
  const r = await post(quien, '/reservas', cuerpoBase(salidaId, extra), randomUUID());
  expect(r.statusCode, r.body).toBe(201);
  return r.json() as Record<string, any>;
}
async function promo(tourId: string, pct: number): Promise<string> {
  const codigo = `P${randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase()}`;
  const r = await env.dev.query(
    `insert into ga.promociones (titulo, codigo, descuento_pct, tour_id) values ('Promo', $1, $2, $3) returning id`,
    [codigo, pct, tourId],
  );
  env.registrarPromo(r.rows[0].id as string);
  return codigo;
}
const codigoDe = (r: { json(): any }) => (r.json() as { code: string }).code;

describe('POST /panel/reservas', () => {
  it('personal crea una reserva confirmada con origen y el total lo calcula el servidor', async () => {
    const e = await escenario();
    const r = await crear(e.salidaId);
    expect(r).toMatchObject({ estado: 'confirmada', origen: 'whatsapp', total_q: 200, anticipo_q: 100, personas: 2 });
    expect(r.confirmada_en).not.toBeNull();
    expect(r.historial.map((h: any) => h.accion)).toContain('crear');
  });

  it('permisos: guía 403, sin token 401; origen web o ausente o campos extra: 400', async () => {
    const e = await escenario();
    expect((await post('guia', '/reservas', cuerpoBase(e.salidaId), randomUUID())).statusCode).toBe(403);
    expect((await post(null, '/reservas', cuerpoBase(e.salidaId), randomUUID())).statusCode).toBe(401);
    for (const mala of [{ origen: 'web' }, { origen: undefined }, { total_q: 1 }, { turnstile_token: 'x' }]) {
      const r = await post('personal', '/reservas', cuerpoBase(e.salidaId, mala), randomUUID());
      expect(r.statusCode, JSON.stringify(mala)).toBe(400);
      expect(codigoDe(r)).toBe('GA_VALIDACION');
    }
    expect((await post('personal', '/reservas', cuerpoBase(e.salidaId))).statusCode).toBe(400); // sin Idempotency-Key
  });

  it('sin plazo de cierre ni tope del 60 % retenido: crea en una salida ya cerrada para la web y pendiente que llena el cupo', async () => {
    const e = await env.escenario({ cupo: 5, horasCorte: 168 }); // corte de 7 días: la web ya no puede reservar
    await env.dev.query(`update ga.salidas set fecha = ga.hoy_gt() + 1 where id = $1`, [e.salidaId]);
    const r = await crear(e.salidaId, { personas: 5, estado: 'pendiente' });
    expect(r.estado).toBe('pendiente');
    expect(r.expira_at).not.toBeNull();
  });

  it('idempotencia: misma clave y cuerpo = 200 con la misma reserva; otro cuerpo = 409', async () => {
    const e = await escenario();
    const key = randomUUID();
    const cuerpo = cuerpoBase(e.salidaId);
    const a = await post('personal', '/reservas', cuerpo, key);
    const b = await post('personal', '/reservas', cuerpo, key);
    expect([a.statusCode, b.statusCode]).toEqual([201, 200]);
    expect(b.json().id).toBe(a.json().id);
    const c = await post('personal', '/reservas', { ...cuerpo, personas: 3 }, key);
    expect(c.statusCode).toBe(409);
    expect(codigoDe(c)).toBe('GA_IDEMPOTENCIA_CONFLICTO');
  });

  it('el cupo sigue mandando (trigger): GA_CUPO_INSUFICIENTE', async () => {
    const e = await escenario({ cupo: 2 });
    await crear(e.salidaId);
    const r = await post('personal', '/reservas', cuerpoBase(e.salidaId, { personas: 1 }), randomUUID());
    expect(r.statusCode).toBe(409);
    expect(codigoDe(r)).toBe('GA_CUPO_INSUFICIENTE');
  });
});

describe('GET /panel/reservas', () => {
  it('lista con filtros, cursor sin repetir ni perder filas, y límite máximo 100', async () => {
    const e = await escenario();
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push((await crear(e.salidaId, { personas: 1 })).id);
    const vistos: string[] = [];
    let cursor: string | null = null;
    do {
      const r = await get('personal', `/reservas?salida_id=${e.salidaId}&limite=2${cursor ? `&cursor=${cursor}` : ''}`);
      expect(r.statusCode, r.body).toBe(200);
      const j = r.json();
      expect(j.items.length).toBeLessThanOrEqual(2);
      vistos.push(...j.items.map((x: any) => x.id));
      cursor = j.siguiente_cursor;
    } while (cursor);
    expect([...vistos].sort()).toEqual([...ids].sort());
    expect(vistos[0]).toBe(ids[2]); // la más nueva primero
    expect((await get('personal', `/reservas?limite=101`)).statusCode).toBe(400);
    expect((await get('personal', `/reservas?cursor=basura`)).statusCode).toBe(400);
    expect((await get('guia', `/reservas`)).statusCode).toBe(403);
  });

  it('una pendiente con el plazo vencido se muestra vencida y los filtros de estado la tratan así', async () => {
    const e = await escenario();
    const id = await env.reservar(e.salidaId, 1, 'pendiente', { expira_at: new Date(Date.now() - 3600_000).toISOString() });
    const venc = (await get('personal', `/reservas?salida_id=${e.salidaId}&estado=vencida`)).json();
    expect(venc.items.map((x: any) => [x.id, x.estado])).toEqual([[id, 'vencida']]);
    expect((await get('personal', `/reservas?salida_id=${e.salidaId}&estado=pendiente`)).json().items).toHaveLength(0);
  });

  it('vistas: por_confirmar (pendientes) y esperando_anticipo (confirmadas sin anticipo cubierto, por confirmada_en)', async () => {
    const e = await escenario();
    const pend = await crear(e.salidaId, { personas: 1, estado: 'pendiente' });
    const a = await crear(e.salidaId, { personas: 2 });
    const b = await crear(e.salidaId, { personas: 2 });
    const porConf = (await get('personal', `/reservas?salida_id=${e.salidaId}&vista=por_confirmar`)).json();
    expect(porConf.items.map((x: any) => x.id)).toEqual([pend.id]);
    let esp = (await get('personal', `/reservas?salida_id=${e.salidaId}&vista=esperando_anticipo`)).json();
    expect(esp.items.map((x: any) => x.id)).toEqual([a.id, b.id]); // la que lleva más tiempo esperando, primero
    await env.pagar(a.id, 100);
    esp = (await get('personal', `/reservas?salida_id=${e.salidaId}&vista=esperando_anticipo`)).json();
    expect(esp.items.map((x: any) => x.id)).toEqual([b.id]);
  });

  it('q busca por código o correo y trata % y _ como texto', async () => {
    const e = await escenario();
    const r = await crear(e.salidaId);
    const porCodigo = (await get('personal', `/reservas?q=${r.codigo}`)).json();
    expect(porCodigo.items.map((x: any) => x.id)).toEqual([r.id]);
    expect((await get('personal', `/reservas?salida_id=${e.salidaId}&q=%25`)).json().items).toHaveLength(0);
  });
});

describe('GET /panel/reservas/:id', () => {
  it('detalle con saldo, pagos e historial', async () => {
    const e = await escenario();
    const r = await crear(e.salidaId);
    await env.pagar(r.id, 50);
    const d = (await get('personal', `/reservas/${r.id}`)).json();
    expect(d).toMatchObject({ id: r.id, total_q: 200, pagado_neto_q: 50, saldo_q: 150, estado_pago: 'parcial' });
    expect(d.pagos).toHaveLength(1);
    expect(d.pagos[0]).toMatchObject({ tipo: 'pago', monto_q: 50 });
    expect(d.historial[0]).toMatchObject({ accion: 'crear', actor: `panel:${SUB.personal}` });
    expect(JSON.stringify(d.historial)).not.toContain('@prueba.test');
  });

  it('404 si no existe, 400 si el id no es UUID, 403 a la guía', async () => {
    expect((await get('personal', `/reservas/${randomUUID()}`)).statusCode).toBe(404);
    expect((await get('personal', `/reservas/no-es-uuid`)).statusCode).toBe(400);
    expect((await get('guia', `/reservas/${randomUUID()}`)).statusCode).toBe(403);
  });
});

describe('GET /panel/salidas/:id/viajeros', () => {
  it('lista viajeros sin correos, con ocupación y saldo; las canceladas no cuentan', async () => {
    const e = await escenario({ cupo: 10 });
    const a = await crear(e.salidaId, { personas: 3 });
    const b = await crear(e.salidaId, { personas: 2 });
    await post('personal', `/reservas/${b.id}/cancelar`, { motivo: 'cliente_pidio' });
    await env.pagar(a.id, 100);
    const r = await get('personal', `/salidas/${e.salidaId}/viajeros`);
    expect(r.statusCode).toBe(200);
    expect(r.body).not.toContain('@prueba.test');
    expect(r.body).not.toContain('"email"');
    const j = r.json();
    expect(j).toMatchObject({ ocupados: 3, disponibles: 7 });
    expect(j.viajeros).toHaveLength(1);
    expect(j.viajeros[0]).toMatchObject({ reserva_id: a.id, personas: 3, saldo_q: 200, estado_pago: 'parcial' });
    expect((await get('personal', `/salidas/${randomUUID()}/viajeros`)).statusCode).toBe(404);
    expect((await get('guia', `/salidas/${e.salidaId}/viajeros`)).statusCode).toBe(403);
  });
});

describe('POST /panel/reservas/:id/confirmar', () => {
  it('pendiente (y vencida) pasa a confirmada; ya confirmada da 409', async () => {
    const e = await escenario();
    const p = await crear(e.salidaId, { estado: 'pendiente' });
    const r = await post('personal', `/reservas/${p.id}/confirmar`);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().estado).toBe('confirmada');
    const otra = await post('personal', `/reservas/${p.id}/confirmar`);
    expect(otra.statusCode).toBe(409);
    expect(codigoDe(otra)).toBe('GA_TRANSICION_INVALIDA');
    const v = await env.reservar(e.salidaId, 1, 'pendiente', { expira_at: new Date(Date.now() - 3600_000).toISOString() });
    expect((await post('personal', `/reservas/${v}/confirmar`)).json().estado).toBe('confirmada');
    expect((await post('guia', `/reservas/${p.id}/confirmar`)).statusCode).toBe(403);
  });

  it('el trigger revisa el cupo al confirmar una vencida', async () => {
    const e = await escenario({ cupo: 2 });
    const v = await env.reservar(e.salidaId, 2, 'pendiente', { expira_at: new Date(Date.now() - 3600_000).toISOString() });
    await crear(e.salidaId, { personas: 2 });
    const r = await post('personal', `/reservas/${v}/confirmar`);
    expect(r.statusCode).toBe(409);
    expect(codigoDe(r)).toBe('GA_CUPO_INSUFICIENTE');
  });
});

describe('POST /panel/reservas/:id/cancelar', () => {
  it('guarda motivo y nota; sugiere 100 % solo con clima_volcan o agencia_cancelo', async () => {
    const e = await escenario();
    const a = await crear(e.salidaId, { personas: 1 });
    const r = await post('personal', `/reservas/${a.id}/cancelar`, { motivo: 'clima_volcan', nota: 'Alerta del volcán' });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ estado: 'cancelada', motivo_cancelacion: 'clima_volcan', nota_cancelacion: 'Alerta del volcán', reembolso_sugerido_pct: 100 });
    const b = await crear(e.salidaId, { personas: 1 });
    expect((await post('personal', `/reservas/${b.id}/cancelar`, { motivo: 'agencia_cancelo' })).json().reembolso_sugerido_pct).toBe(100);
    const c = await crear(e.salidaId, { personas: 1 });
    expect((await post('personal', `/reservas/${c.id}/cancelar`, { motivo: 'cliente_pidio' })).json().reembolso_sugerido_pct).toBeNull();
    const d = (await get('personal', `/reservas/${c.id}`)).json();
    expect(d.historial.map((h: any) => h.accion)).toContain('cancelar');
  });

  it('motivo inválido u "otro" sin nota: 400; ya cancelada: 409; guía: 403', async () => {
    const e = await escenario();
    const a = await crear(e.salidaId, { personas: 1 });
    expect((await post('personal', `/reservas/${a.id}/cancelar`, { motivo: 'porque si' })).statusCode).toBe(400);
    expect((await post('personal', `/reservas/${a.id}/cancelar`, { motivo: 'otro' })).statusCode).toBe(400);
    expect((await post('personal', `/reservas/${a.id}/cancelar`, {})).statusCode).toBe(400);
    expect((await post('guia', `/reservas/${a.id}/cancelar`, { motivo: 'duplicada' })).statusCode).toBe(403);
    expect((await post('personal', `/reservas/${a.id}/cancelar`, { motivo: 'otro', nota: 'x' })).statusCode).toBe(200);
    const otra = await post('personal', `/reservas/${a.id}/cancelar`, { motivo: 'duplicada' });
    expect(otra.statusCode).toBe(409);
    expect(codigoDe(otra)).toBe('GA_TRANSICION_INVALIDA');
  });
});

describe('POST /panel/reservas/:id/reactivar', () => {
  it('reactiva una cancelada y limpia el motivo; si ya no hay cupo, 409', async () => {
    const e = await escenario({ cupo: 2 });
    const a = await crear(e.salidaId, { personas: 2 });
    await post('personal', `/reservas/${a.id}/cancelar`, { motivo: 'cliente_pidio' });
    const r = await post('personal', `/reservas/${a.id}/reactivar`, { estado: 'confirmada' });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ estado: 'confirmada', motivo_cancelacion: null });
    expect((await post('personal', `/reservas/${a.id}/reactivar`, { estado: 'confirmada' })).statusCode).toBe(409);

    await post('personal', `/reservas/${a.id}/cancelar`, { motivo: 'cliente_pidio' });
    await crear(e.salidaId, { personas: 2 }); // ocupa el cupo
    const sinCupo = await post('personal', `/reservas/${a.id}/reactivar`, { estado: 'confirmada' });
    expect(sinCupo.statusCode).toBe(409);
    expect(codigoDe(sinCupo)).toBe('GA_CUPO_INSUFICIENTE');
    expect((await post('personal', `/reservas/${a.id}/reactivar`, { estado: 'pagada' })).statusCode).toBe(400);
    expect((await post('guia', `/reservas/${a.id}/reactivar`, { estado: 'confirmada' })).statusCode).toBe(403);
  });
});

describe('POST /panel/reservas/:id/cambiar-salida', () => {
  it('mueve a otra salida del mismo tour, mantiene el precio y cuenta los cambios previos', async () => {
    const e = await escenario();
    const s2 = await env.salida(e.tourId, 10, (await env.dev.query(`select (ga.hoy_gt() + 20)::text as f`)).rows[0].f);
    const s3 = await env.salida(e.tourId, 10, (await env.dev.query(`select (ga.hoy_gt() + 30)::text as f`)).rows[0].f);
    const a = await crear(e.salidaId);
    const r1 = await post('personal', `/reservas/${a.id}/cambiar-salida`, { salida_id: s2 });
    expect(r1.statusCode, r1.body).toBe(200);
    expect(r1.json()).toMatchObject({ cambio_tardio: false, cambios_previos: 0, total_q: 200, salida: { id: s2 } });
    const r2 = await post('personal', `/reservas/${a.id}/cambiar-salida`, { salida_id: s3 });
    expect(r2.json()).toMatchObject({ cambios_previos: 1, cambios_fecha: 2 });
    expect(r1.json()).not.toHaveProperty('precio_salida_destino_q'); // misma tarifa: no se informa
  });

  it('si la salida destino tiene otro precio, se mantiene el de la reserva y se informa precio_salida_destino_q', async () => {
    const e = await escenario();
    const s2 = await env.salida(e.tourId, 10, (await env.dev.query(`select (ga.hoy_gt() + 20)::text as f`)).rows[0].f);
    await env.dev.query(`update ga.salidas set precio_q = 999 where id = $1`, [s2]);
    const a = await crear(e.salidaId);
    const r = await post('personal', `/reservas/${a.id}/cambiar-salida`, { salida_id: s2 });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ total_q: 200, precio_salida_destino_q: 999 });
  });

  it('cambio_tardio si faltan menos de 48 h; otro tour 422; guía 403; misma salida 400', async () => {
    const e = await escenario({ dias: 1 });
    const destino = await env.salida(e.tourId, 10, (await env.dev.query(`select (ga.hoy_gt() + 20)::text as f`)).rows[0].f);
    const a = await crear(e.salidaId);
    const otroTour = await escenario();
    expect((await post('personal', `/reservas/${a.id}/cambiar-salida`, { salida_id: otroTour.salidaId })).statusCode).toBe(422);
    expect((await post('personal', `/reservas/${a.id}/cambiar-salida`, { salida_id: e.salidaId })).statusCode).toBe(400);
    expect((await post('guia', `/reservas/${a.id}/cambiar-salida`, { salida_id: destino })).statusCode).toBe(403);
    const r = await post('personal', `/reservas/${a.id}/cambiar-salida`, { salida_id: destino });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().cambio_tardio).toBe(true);
  });
});

describe('POST /panel/reservas/:id/personas', () => {
  it('recalcula con el precio y el descuento guardados, y el anticipo con el % guardado', async () => {
    const e = await escenario();
    const codigo = await promo(e.tourId, 10);
    const a = await crear(e.salidaId, { codigo_promo: codigo });
    expect(a).toMatchObject({ total_q: 180, descuento_q: 20, anticipo_q: 90 });
    // El precio del tour cambia después: la reserva conserva el suyo.
    await env.dev.query(`update ga.tours set precio_q = 999 where id = $1`, [e.tourId]);
    const r = await post('personal', `/reservas/${a.id}/personas`, { personas: 3 });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ personas: 3, subtotal_q: 300, descuento_q: 30, total_q: 270, anticipo_q: 135, descuento_pct: 10 });
    expect(r.json().historial.map((h: any) => h.accion)).toContain('cambiar_personas');
  });

  it('acompañantes (ATV) y validaciones; sin cupo 409; guía 403', async () => {
    const e = await escenario({ cupo: 3, acompanante: 50 });
    const a = await crear(e.salidaId, { personas: 2, acompanantes: 1 });
    expect(a.total_q).toBe(250);
    const r = await post('personal', `/reservas/${a.id}/personas`, { personas: 2, acompanantes: 2 });
    expect(r.json()).toMatchObject({ total_q: 300, acompanantes: 2 });
    expect((await post('personal', `/reservas/${a.id}/personas`, { personas: 1, acompanantes: 2 })).statusCode).toBe(400);
    expect((await post('personal', `/reservas/${a.id}/personas`, { personas: 0 })).statusCode).toBe(400);
    const sinCupo = await post('personal', `/reservas/${a.id}/personas`, { personas: 5, acompanantes: 0 });
    expect(sinCupo.statusCode).toBe(409);
    expect(codigoDe(sinCupo)).toBe('GA_CUPO_INSUFICIENTE');
    expect((await post('guia', `/reservas/${a.id}/personas`, { personas: 1 })).statusCode).toBe(403);
    const sinAcomp = await escenario();
    const b = await crear(sinAcomp.salidaId);
    const x = await post('personal', `/reservas/${b.id}/personas`, { personas: 2, acompanantes: 1 });
    expect(x.statusCode).toBe(422);
    expect(codigoDe(x)).toBe('GA_ACOMPANANTES_NO_ADMITIDOS');
  });
});

describe('POST /panel/reservas/:id/cortesia', () => {
  // El trigger de cortesía exige un dueño activo real en la base; existe solo durante estas pruebas.
  beforeAll(async () => {
    if (!app) return;
    await env.dev.query(
      `insert into ga.usuarios_panel (cognito_sub, email, rol, activo) values ($1, $2, 'dueno', true)`,
      [SUB.dueno, `dueno-${sufijo}@prueba.test`],
    );
  });
  afterAll(async () => {
    if (!app) return;
    await borrarUsuariosPanel(env.dev, [SUB.dueno]);
  });
  it('solo el dueño: total Q0, pagada, sin anticipo, a su nombre', async () => {
    const e = await escenario();
    const a = await crear(e.salidaId);
    for (const q of ['admin', 'personal', 'guia'] as const) {
      expect((await post(q, `/reservas/${a.id}/cortesia`, { motivo: 'Invitado', confirmar: true })).statusCode, q).toBe(403);
    }
    const r = await post('dueno', `/reservas/${a.id}/cortesia`, { motivo: 'Invitado del dueño', confirmar: true });
    expect(r.statusCode, r.body).toBe(200);
    const j = r.json();
    expect(j).toMatchObject({ total_q: 0, anticipo_q: 0, estado: 'pagada', saldo_q: 0 });
    expect(j.cortesia).toMatchObject({ motivo: 'Invitado del dueño', por: `panel:${SUB.dueno}` });
    expect(j.historial.map((h: any) => h.accion)).toContain('cortesia');
    expect((await post('dueno', `/reservas/${a.id}/cortesia`, { motivo: 'Otra vez', confirmar: true })).statusCode).toBe(409);
  });

  it('exige confirmar:true y motivo; una pendiente pasa sola a pagada; con pagos registrados 409', async () => {
    const e = await escenario();
    const a = await crear(e.salidaId, { estado: 'pendiente' });
    expect((await post('dueno', `/reservas/${a.id}/cortesia`, { motivo: 'Invitado', confirmar: false })).statusCode).toBe(400);
    expect((await post('dueno', `/reservas/${a.id}/cortesia`, { confirmar: true })).statusCode).toBe(400);
    const r = await post('dueno', `/reservas/${a.id}/cortesia`, { motivo: 'Invitado', confirmar: true });
    expect(r.json().estado).toBe('pagada');
    const b = await crear(e.salidaId, { personas: 1 });
    await env.pagar(b.id, 10);
    const c = await post('dueno', `/reservas/${b.id}/cortesia`, { motivo: 'Invitado', confirmar: true });
    expect(c.statusCode).toBe(409);
  });
});

describe('GET /panel/reservas/export.csv', () => {
  it('admin descarga el CSV; personal 403; neutraliza fórmulas y deja auditoría sin datos personales', async () => {
    const e = await escenario();
    await crear(e.salidaId, { nombre: '=HYPERLINK("http://x")', personas: 1 });
    await crear(e.salidaId, { nombre: 'Ana, "la" Pérez', personas: 1 });
    expect((await get('personal', `/reservas/export.csv?salida_id=${e.salidaId}`)).statusCode).toBe(403);
    expect((await get('guia', `/reservas/export.csv`)).statusCode).toBe(403);
    const r = await get('admin', `/reservas/export.csv?salida_id=${e.salidaId}&q=Pe`);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.headers['content-type']).toContain('text/csv');
    expect(r.headers['content-disposition']).toContain('attachment');
    const todo = await get('admin', `/reservas/export.csv?salida_id=${e.salidaId}`);
    const lineas = todo.body.replace(/^﻿/, '').trim().split('\r\n');
    expect(lineas[0]).toMatch(/^codigo,estado,origen,/);
    expect(lineas).toHaveLength(3);
    expect(todo.body).toContain(`'=HYPERLINK(""http://x"")`);
    expect(todo.body).not.toMatch(/,=HYPERLINK/);
    expect(todo.body).toContain('"Ana, ""la"" Pérez"');

    const aud = await env.dev.query(
      `select cambios from ga.auditoria where entidad = 'reservaciones' and accion = 'exportar' and actor = $1
       order by creado_en desc limit 2`, [`panel:${SUB.admin}`]);
    expect(aud.rows.length).toBeGreaterThan(0);
    const texto = JSON.stringify(aud.rows);
    expect(texto).toContain(e.salidaId);
    expect(texto).not.toContain('@prueba.test');
    expect(aud.rows[1].cambios.filtros.con_busqueda).toBe(true); // la consulta con q va segunda (más antigua)
    expect(texto).not.toContain('"Pe"');
  });

  it('celdaCsv neutraliza = + - @ y control', () => {
    for (const s of ['=1+1', '+1', '-1', '@x', '\tx']) expect(celdaCsv(s).startsWith("'")).toBe(true);
    expect(celdaCsv('normal')).toBe('normal');
    expect(celdaCsv(null)).toBe('');
  });
});
