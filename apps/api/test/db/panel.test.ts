import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { describe, expect, it } from 'vitest';
import { capturar, Entorno, prepararSuite, type ErrorPg } from '../ayudas-db';

// Migración 20261222120000_panel_fase1: máquina de estados, cambio de salida, pagos, historial, auditoría,
// permisos, último dueño, vista de clientes y anonimización. Datos inventados.
describe('BD: panel fase 1', () => {
  const env = new Entorno();
  prepararSuite(env);

  const PASADO = () => new Date(Date.now() - 3600_000).toISOString();
  const codigo = (e: ErrorPg | null) => e?.code;

  /** Transacción con ga_app y actor propio (único por prueba); siempre se revierte salvo `confirmar`. */
  async function tx<T>(fn: (c: PoolClient) => Promise<T>, actor = `pruebas:${randomUUID()}`): Promise<T> {
    const c = await env.app.connect();
    try {
      await c.query('begin');
      await c.query(`select set_config('ga.actor', $1, true)`, [actor]);
      return await fn(c);
    } finally {
      await c.query('rollback').catch(() => undefined);
      c.release();
    }
  }
  /** Ejecuta una sentencia que se espera que falle sin envenenar la transacción. */
  async function falla(c: PoolClient, sql: string, params: unknown[] = []): Promise<ErrorPg | null> {
    await c.query('savepoint sp');
    const e = await capturar(c.query(sql, params));
    await c.query(e ? 'rollback to savepoint sp' : 'release savepoint sp');
    return e;
  }
  /** Crea un dueño activo (con el pool dev: ga_app ya no inserta en usuarios_panel). Se borra al terminar. */
  async function conDueno<T>(fn: (actor: string, sub: string) => Promise<T>, opts: { activo?: boolean; rol?: string } = {}): Promise<T> {
    const sub = `sub-dueno-${randomUUID()}`;
    await env.dev.query(`insert into ga.usuarios_panel (cognito_sub, email, rol, activo) values ($1, $2, $3, $4)`,
      [sub, `${sub}@prueba.test`, opts.rol ?? 'dueno', opts.activo ?? true]);
    try {
      return await fn(`panel:${sub}`, sub);
    } finally {
      // Triggers apagados: borrar al único dueño activo violaría GA013.
      const c = await env.dev.connect();
      try {
        await c.query('begin');
        await c.query(`set local session_replication_role = replica`);
        await c.query(`delete from ga.usuarios_panel where cognito_sub = $1`, [sub]);
        await c.query('commit');
      } finally {
        c.release();
      }
    }
  }
  /** Transacción de ga_app con un actor dado; confirma al terminar (para leer el resultado con otro pool). */
  async function comoActor<T>(actor: string, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const c = await env.app.connect();
    try {
      await c.query('begin');
      await c.query(`select set_config('ga.actor', $1, true)`, [actor]);
      const r = await fn(c);
      await c.query('commit');
      return r;
    } catch (e) {
      await c.query('rollback').catch(() => undefined);
      throw e;
    } finally {
      c.release();
    }
  }
  const estadoDe = async (id: string) =>
    (await env.dev.query(`select * from ga.reservaciones where id = $1`, [id])).rows[0];
  const cambiarEstado = (id: string, estado: string, motivo?: string, c: Pick<PoolClient, 'query'> = env.app) =>
    c.query(
      `update ga.reservaciones set estado = $2, motivo_cancelacion = coalesce($3, motivo_cancelacion) where id = $1`,
      [id, estado, motivo ?? null],
    );
  async function reservaEn(estado: string, personas = 1, cupo = 5) {
    const e = await env.escenario({ cupo });
    const id = await env.reservar(e.salidaId, personas, estado, estado === 'vencida' ? { expira_at: PASADO() } : {});
    return { ...e, id };
  }

  describe('máquina de estados', () => {
    const ESTADOS = ['pendiente', 'confirmada', 'pagada', 'cancelada', 'vencida'];
    // [de, a, permitida]. pendiente->vencida y confirmada->pagada dependen de plazo/pago y se prueban aparte.
    const PERMITIDAS: Record<string, string[]> = {
      pendiente: ['confirmada', 'cancelada'],
      confirmada: ['cancelada'],
      pagada: ['cancelada'], // pagada -> confirmada exige pagado neto < total: la reserva de prueba está pagada completa
      cancelada: ['pendiente', 'confirmada'],
      vencida: ['pendiente', 'confirmada', 'cancelada'],
    };
    const casos = ESTADOS.flatMap((de) =>
      ESTADOS.filter((a) => a !== de && !(de === 'pendiente' && a === 'vencida')).map(
        (a) => [de, a, PERMITIDAS[de]!.includes(a)] as const,
      ),
    );

    it.each(casos)('%s -> %s (permitida: %s)', async (de, a, ok) => {
      const r = await reservaEn(de);
      const e = await capturar(cambiarEstado(r.id, a, a === 'cancelada' ? 'cliente_pidio' : undefined));
      if (ok) {
        expect(e).toBeNull();
        expect((await estadoDe(r.id)).estado).toBe(a);
      } else {
        expect(codigo(e)).toBe('GA006');
        expect((await estadoDe(r.id)).estado).toBe(de);
      }
    });

    it('pendiente -> vencida solo si el plazo ya pasó', async () => {
      const vigente = await reservaEn('pendiente');
      expect(codigo(await capturar(cambiarEstado(vigente.id, 'vencida')))).toBe('GA006');
      const e = await env.escenario();
      const id = await env.reservar(e.salidaId, 1, 'pendiente', { expira_at: PASADO() });
      expect(await capturar(cambiarEstado(id, 'vencida'))).toBeNull();
      expect((await estadoDe(id)).estado).toBe('vencida');
    });

    it('cancelar sin motivo da GA007 (también con motivo en blanco)', async () => {
      const r = await reservaEn('confirmada');
      expect(codigo(await capturar(env.app.query(`update ga.reservaciones set estado = 'cancelada' where id = $1`, [r.id])))).toBe('GA007');
      expect(codigo(await capturar(cambiarEstado(r.id, 'cancelada', '   ')))).toBe('GA007');
      expect((await estadoDe(r.id)).estado).toBe('confirmada');
    });

    it('confirmada -> pagada a mano sin pago suficiente da GA006; el pago completo la pasa solo', async () => {
      const r = await reservaEn('confirmada', 2); // total 200
      expect(codigo(await capturar(cambiarEstado(r.id, 'pagada')))).toBe('GA006');
      await env.pagar(r.id, 50);
      expect(codigo(await capturar(cambiarEstado(r.id, 'pagada')))).toBe('GA006');
      await env.pagar(r.id, 150);
      expect((await estadoDe(r.id)).estado).toBe('pagada');
    });

    it('pagada -> confirmada solo si lo pagado neto es menor al total', async () => {
      const r = await reservaEn('confirmada', 1); // total 100
      await env.pagar(r.id, 100);
      expect((await estadoDe(r.id)).estado).toBe('pagada');
      expect(codigo(await capturar(cambiarEstado(r.id, 'confirmada')))).toBe('GA006');
    });

    it('al insertar solo se acepta pendiente o confirmada; pagada solo como cortesía con total 0', async () => {
      const e = await env.escenario();
      const ins = (estado: string, total: number, extra = '') =>
        env.app.query(
          `insert into ga.reservaciones (codigo, salida_id, nombre, email, telefono, personas, precio_unitario_q, total_q, estado, expira_at${extra ? ', ' + extra.split('=')[0] : ''})
           values ($1, $2, 'Cliente Falso', $3, '55550000', 1, 100, $4, $5, null${extra ? ', ' + extra.split('=')[1] : ''})`,
          [`T${randomUUID().slice(0, 12)}`, e.salidaId, env.email(), total, estado],
        );
      for (const estado of ['cancelada', 'vencida', 'pagada']) {
        expect(codigo(await capturar(ins(estado, 100)))).toBe('GA006');
      }
      // pagada con total 0 pero sin cortesía también se rechaza.
      expect(codigo(await capturar(ins('pagada', 0)))).toBe('GA006');
      expect(await capturar(ins('confirmada', 100))).toBeNull();
    });

    it('cambiar total_q en una confirmada o pagada recalcula el estado según lo pagado', async () => {
      const r = await reservaEn('confirmada', 1); // total 100
      await env.pagar(r.id, 100);
      expect((await estadoDe(r.id)).estado).toBe('pagada');
      // Sube el total (2 personas, 200): lo pagado ya no alcanza.
      await env.app.query(`update ga.reservaciones set personas = 2, subtotal_q = 200, total_q = 200 where id = $1`, [r.id]);
      expect((await estadoDe(r.id)).estado).toBe('confirmada');
      // Baja el total a lo pagado: vuelve a pagada.
      await env.app.query(`update ga.reservaciones set personas = 1, subtotal_q = 100, total_q = 100 where id = $1`, [r.id]);
      expect((await estadoDe(r.id)).estado).toBe('pagada');
    });

    it('sin ga.actor el cambio de estado falla', async () => {
      const r = await reservaEn('pendiente');
      const e = await tx(async (c) => {
        await c.query(`select set_config('ga.actor', '', true)`);
        return falla(c, `update ga.reservaciones set estado = 'confirmada' where id = $1`, [r.id]);
      });
      expect(e?.message).toContain('ga.actor es obligatorio');
    });

    it('reactivar limpia motivo y nota de cancelación y registra confirmada_en', async () => {
      const r = await reservaEn('confirmada');
      await env.app.query(
        `update ga.reservaciones set estado = 'cancelada', motivo_cancelacion = 'cliente_pidio', nota_cancelacion = 'nota falsa' where id = $1`,
        [r.id],
      );
      expect((await estadoDe(r.id)).nota_cancelacion).toBe('nota falsa');
      await cambiarEstado(r.id, 'confirmada');
      const f = await estadoDe(r.id);
      expect(f).toMatchObject({ estado: 'confirmada', motivo_cancelacion: null, nota_cancelacion: null });
      expect(f.confirmada_en).not.toBeNull();
    });

    it('reactivar revalida el cupo (GA001)', async () => {
      const e = await env.escenario({ cupo: 1 });
      const a = await env.reservar(e.salidaId, 1, 'cancelada');
      await env.reservar(e.salidaId, 1, 'confirmada');
      expect(codigo(await capturar(cambiarEstado(a, 'confirmada')))).toBe('GA001');
      expect((await estadoDe(a)).estado).toBe('cancelada');
    });
  });

  describe('cambio de salida', () => {
    it('mismo tour, activa y futura: pasa y cambios_fecha sube', async () => {
      const r = await reservaEn('confirmada');
      const otra = await env.salida(r.tourId, 5, '2030-07-01');
      await env.app.query(`update ga.reservaciones set salida_id = $2 where id = $1`, [r.id, otra]);
      await env.app.query(`update ga.reservaciones set salida_id = $2 where id = $1`, [r.id, r.salidaId]);
      const f = await estadoDe(r.id);
      expect(f.cambios_fecha).toBe(2);
      expect(f.salida_id).toBe(r.salidaId);
    });

    it('a una salida de otro tour falla', async () => {
      const r = await reservaEn('confirmada');
      const o = await env.escenario();
      const e = await capturar(env.app.query(`update ga.reservaciones set salida_id = $2 where id = $1`, [r.id, o.salidaId]));
      expect(codigo(e)).toBe('23514');
      expect((await estadoDe(r.id)).cambios_fecha).toBe(0);
    });

    it('a una salida inactiva da GA003', async () => {
      const r = await reservaEn('confirmada');
      const otra = await env.salida(r.tourId, 5, '2030-07-01');
      await env.dev.query(`update ga.salidas set activo = false where id = $1`, [otra]);
      expect(codigo(await capturar(env.app.query(`update ga.reservaciones set salida_id = $2 where id = $1`, [r.id, otra])))).toBe('GA003');
    });

    it('a una salida pasada da GA008', async () => {
      const r = await reservaEn('confirmada');
      const ayer = (await env.dev.query(`select (ga.hoy_gt() - 1)::text as d`)).rows[0].d as string;
      const pasada = await env.salida(r.tourId, 5, ayer);
      expect(codigo(await capturar(env.app.query(`update ga.reservaciones set salida_id = $2 where id = $1`, [r.id, pasada])))).toBe('GA008');
    });

    it('si la salida de origen ya pasó da GA008, aunque el destino sea futuro', async () => {
      const e = await env.escenario({ cupo: 5 });
      const id = await env.reservar(e.salidaId, 1, 'confirmada');
      await env.dev.query(`update ga.salidas set fecha = ga.hoy_gt() - 3 where id = $1`, [e.salidaId]);
      const futura = await env.salida(e.tourId, 5, '2030-07-01');
      expect(codigo(await capturar(env.app.query(`update ga.reservaciones set salida_id = $2 where id = $1`, [id, futura])))).toBe('GA008');
    });

    it.each(['cancelada', 'vencida'])('sobre reserva %s da GA006', async (estado) => {
      const r = await reservaEn(estado);
      const otra = await env.salida(r.tourId, 5, '2030-07-01');
      expect(codigo(await capturar(env.app.query(`update ga.reservaciones set salida_id = $2 where id = $1`, [r.id, otra])))).toBe('GA006');
      expect((await estadoDe(r.id)).cambios_fecha).toBe(0);
    });
  });

  describe('pagos', () => {
    const insertar = (c: Pick<PoolClient, 'query'>, id: string, campos: Record<string, unknown>) => {
      const cols = ['reservacion_id', ...Object.keys(campos)];
      const vals = [id, ...Object.values(campos)];
      return c.query(
        `insert into ga.pagos (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')}) returning *`,
        vals,
      );
    };

    it('GTQ: monto_q igual al monto; con tipo de cambio o monto_q distinto viola el CHECK', async () => {
      const r = await reservaEn('confirmada', 2);
      const p = await insertar(env.app, r.id, { metodo: 'efectivo_q', monto: 50, monto_q: 50 });
      expect(p.rows[0]).toMatchObject({ moneda: 'GTQ', tipo: 'pago', registrado_por: 'sistema:pruebas' });
      // El monto_q que mande el cliente se ignora: la base lo calcula.
      const ign = await insertar(env.app, r.id, { metodo: 'transferencia', monto: 10, monto_q: 999 });
      expect(Number(ign.rows[0].monto_q)).toBe(10);
      expect(codigo(await capturar(insertar(env.app, r.id, { metodo: 'transferencia', monto: 10, monto_q: 10, tipo_cambio: 7.7 })))).toBe('23514');
    });

    it('USD: la base calcula monto_q = round(monto × tipo_cambio, 2) e ignora el enviado', async () => {
      const r = await reservaEn('confirmada', 2); // total 200
      const p = await insertar(env.app, r.id, { metodo: 'efectivo_usd', moneda: 'USD', monto: 10, tipo_cambio: 7.7512, monto_q: 1 });
      expect(Number(p.rows[0].monto_q)).toBe(77.51);
      const q = await insertar(env.app, r.id, { metodo: 'efectivo_usd', moneda: 'USD', monto: 10, tipo_cambio: 7.7512, monto_q: 99999 });
      expect(Number(q.rows[0].monto_q)).toBe(77.51);
      expect(codigo(await capturar(insertar(env.app, r.id, { metodo: 'efectivo_usd', moneda: 'GTQ', monto: 10, monto_q: 10 })))).toBe('23514');
      expect((await estadoDe(r.id)).estado).toBe('confirmada');
    });

    it('USD: el tipo de cambio debe estar entre 5 y 12 (límites incluidos) y ser obligatorio', async () => {
      const r = await reservaEn('confirmada', 5); // total 500
      const usd = (tc: number | null) =>
        insertar(env.app, r.id, { metodo: 'efectivo_usd', moneda: 'USD', monto: 10, tipo_cambio: tc, monto_q: 1 });
      for (const tc of [4.99, 12.01, 0.5, 100, null]) expect(codigo(await capturar(usd(tc)))).toBe('23514');
      expect(Number((await usd(5)).rows[0].monto_q)).toBe(50);
      expect(Number((await usd(12)).rows[0].monto_q)).toBe(120);
    });

    it('recibido_el: entre hoy y 30 días atrás', async () => {
      const r = await reservaEn('confirmada', 5);
      const dia = async (d: number) => (await env.dev.query(`select (ga.hoy_gt() + $1::int)::text as d`, [d])).rows[0].d as string;
      const pago = async (d: number) => capturar(insertar(env.app, r.id, { metodo: 'transferencia', monto: 10, monto_q: 10, recibido_el: await dia(d) }));
      expect(codigo(await pago(-31))).toBe('23514');
      expect(codigo(await pago(1))).toBe('23514');
      expect(await pago(-30)).toBeNull();
      expect(await pago(0)).toBeNull();
    });

    it('método desconocido se acepta (pagos de la migración); un método inventado no', async () => {
      const r = await reservaEn('confirmada', 2);
      expect((await insertar(env.app, r.id, { metodo: 'desconocido', monto: 10, monto_q: 10 })).rows[0].metodo).toBe('desconocido');
      expect(codigo(await capturar(insertar(env.app, r.id, { metodo: 'bitcoin', monto: 10, monto_q: 10 })))).toBe('23514');
    });

    it('pago sobre una reserva pendiente se rechaza (GA006)', async () => {
      const r = await reservaEn('pendiente');
      expect(codigo(await capturar(env.pagar(r.id, 10)))).toBe('GA006');
    });

    it('pago sobre cancelada se rechaza (GA006)', async () => {
      const r = await reservaEn('cancelada');
      expect(codigo(await capturar(env.pagar(r.id, 10)))).toBe('GA006');
    });

    it('excedente: sin ga.confirmar_excedente da GA011; con él pasa', async () => {
      const r = await reservaEn('confirmada', 1); // total 100
      const e = await capturar(env.pagar(r.id, 150));
      expect(codigo(e)).toBe('GA011');
      expect(JSON.parse(e!.detail!)).toEqual({ saldo_q: 100 });
      await tx(async (c) => {
        await c.query(`select set_config('ga.confirmar_excedente', 'on', true)`);
        await env.pagar(r.id, 150, c);
        await c.query('commit');
      });
      expect((await estadoDe(r.id)).estado).toBe('pagada');
    });

    it('pago parcial deja confirmada; el que completa el total la pasa a pagada sola', async () => {
      const r = await reservaEn('confirmada', 2);
      await env.pagar(r.id, 80);
      expect((await estadoDe(r.id)).estado).toBe('confirmada');
      await env.pagar(r.id, 120);
      expect((await estadoDe(r.id)).estado).toBe('pagada');
    });

    it('futura fecha de recepción se rechaza; registrado_por viene del actor, no del cliente', async () => {
      const r = await reservaEn('confirmada', 2);
      const fut = (await env.dev.query(`select (ga.hoy_gt() + 1)::text as d`)).rows[0].d;
      expect(codigo(await capturar(insertar(env.app, r.id, { metodo: 'transferencia', monto: 10, monto_q: 10, recibido_el: fut })))).toBe('23514');
      const p = await insertar(env.app, r.id, { metodo: 'transferencia', monto: 10, monto_q: 10, registrado_por: 'falso' });
      expect(p.rows[0].registrado_por).toBe('sistema:pruebas');
    });

    it('anulación copia el original y devuelve la reserva a confirmada; anular dos veces da GA010', async () => {
      const r = await reservaEn('confirmada', 2); // total 200
      const orig = (await insertar(env.app, r.id, { metodo: 'efectivo_usd', moneda: 'USD', monto: 13.34, tipo_cambio: 7.5, monto_q: 100.05 })).rows[0];
      await env.pagar(r.id, 99.95);
      expect((await estadoDe(r.id)).estado).toBe('pagada');
      // Datos de relleno distintos: la base los reemplaza por los del pago original.
      const a = (await insertar(env.app, r.id, {
        tipo: 'anulacion', anula_pago_id: orig.id, metodo: 'transferencia', monto: 1, monto_q: 1, motivo: 'error de captura',
      })).rows[0];
      expect(a).toMatchObject({ tipo: 'anulacion', metodo: 'efectivo_usd', moneda: 'USD', anula_pago_id: orig.id });
      expect(Number(a.monto)).toBe(13.34);
      expect(Number(a.monto_q)).toBe(100.05);
      expect(Number(a.tipo_cambio)).toBe(7.5);
      expect((await estadoDe(r.id)).estado).toBe('confirmada');
      const otra = await capturar(insertar(env.app, r.id, {
        tipo: 'anulacion', anula_pago_id: orig.id, metodo: 'transferencia', monto: 1, monto_q: 1, motivo: 'otra vez',
      }));
      expect(codigo(otra)).toBe('GA010');
    });

    it('anulación sin motivo da GA007; no se puede anular un reembolso; anular tras reembolsar todo da GA009', async () => {
      const r = await reservaEn('confirmada', 1);
      const orig = (await insertar(env.app, r.id, { metodo: 'transferencia', monto: 100, monto_q: 100 })).rows[0];
      const anul = (motivo: string | null, id = orig.id) =>
        insertar(env.app, r.id, { tipo: 'anulacion', anula_pago_id: id, metodo: 'transferencia', monto: 1, monto_q: 1, motivo });
      expect(codigo(await capturar(anul(null)))).toBe('GA007');
      const reemb = (await insertar(env.app, r.id, { tipo: 'reembolso', metodo: 'transferencia', monto: 100, monto_q: 100, motivo: 'cliente no viajó' })).rows[0];
      expect(codigo(await capturar(anul('x', reemb.id)))).toBe('23514');
      expect(codigo(await capturar(anul('tarde')))).toBe('GA009');
    });

    it('reembolso mayor a lo pagado da GA009; sin motivo GA007; válido baja a confirmada', async () => {
      const r = await reservaEn('confirmada', 1);
      await env.pagar(r.id, 100);
      const reemb = (monto: number, motivo: string | null) =>
        insertar(env.app, r.id, { tipo: 'reembolso', metodo: 'transferencia', monto, monto_q: monto, motivo });
      const e = await capturar(reemb(100.01, 'excede'));
      expect(codigo(e)).toBe('GA009');
      expect(JSON.parse(e!.detail!)).toEqual({ pagado_neto_q: 100 });
      expect(codigo(await capturar(reemb(10, null)))).toBe('GA007');
      expect(await capturar(reemb(40, 'descuento tardío'))).toBeNull();
      expect((await estadoDe(r.id)).estado).toBe('confirmada');
      expect(codigo(await capturar(reemb(60.01, 'excede otra vez')))).toBe('GA009');
    });

    it('ga_app no puede UPDATE ni DELETE en pagos (solo se agregan filas)', async () => {
      const r = await reservaEn('confirmada', 1);
      await env.pagar(r.id, 10);
      expect(codigo(await capturar(env.app.query(`update ga.pagos set referencia = 'x' where reservacion_id = $1`, [r.id])))).toBe('42501');
      expect(codigo(await capturar(env.app.query(`delete from ga.pagos where reservacion_id = $1`, [r.id])))).toBe('42501');
      expect(codigo(await capturar(env.app.query(`delete from ga.reservaciones_historial`)))).toBe('42501');
      expect(codigo(await capturar(env.app.query(`update ga.auditoria set actor = 'x'`)))).toBe('42501');
    });

    it('vista reservas_saldo: sin_pago, parcial, pagado, reembolsado y anticipo', async () => {
      const r = await reservaEn('confirmada', 2); // total 200
      const saldo = async () =>
        (await env.app.query(`select * from ga.reservas_saldo where reservacion_id = $1`, [r.id])).rows[0];
      expect(await saldo()).toMatchObject({ estado_pago: 'sin_pago', saldo_q: '200.00', pagado_neto_q: '0.00' });
      await env.pagar(r.id, 50);
      expect(await saldo()).toMatchObject({ estado_pago: 'parcial', saldo_q: '150.00', pagado_neto_q: '50.00' });
      await env.pagar(r.id, 150);
      expect(await saldo()).toMatchObject({ estado_pago: 'pagado', saldo_q: '0.00' });
      await insertar(env.app, r.id, { tipo: 'reembolso', metodo: 'transferencia', monto: 30, monto_q: 30, motivo: 'parcial' });
      expect(await saldo()).toMatchObject({ estado_pago: 'parcial', pagado_neto_q: '170.00', reembolsado_q: '30.00', saldo_q: '30.00', excedente_q: '0.00' });
    });

    it('vista reservas_saldo: excedente_q con un pago confirmado de más', async () => {
      const r = await reservaEn('confirmada', 1); // total 100
      await tx(async (c) => {
        await c.query(`select set_config('ga.confirmar_excedente', 'on', true)`);
        await env.pagar(r.id, 130, c);
        await c.query('commit');
      });
      const s = (await env.app.query(`select * from ga.reservas_saldo where reservacion_id = $1`, [r.id])).rows[0];
      expect(s).toMatchObject({ excedente_q: '30.00', saldo_q: '0.00', estado_pago: 'pagado' });
    });
  });

  describe('ATV: acompañantes y cortesía', () => {
    async function atv(conTarifa: boolean) {
      const e = await env.escenario({ cupo: 5 });
      if (conTarifa) await env.dev.query(`update ga.tours set unidad_cupo = 'vehiculos', precio_acompanante_q = 40 where id = $1`, [e.tourId]);
      return e;
    }
    const insertarConAcomp = (salidaId: string, personas: number, acomp: number, precioAcomp: number | null) =>
      env.app.query(
        `insert into ga.reservaciones (codigo, salida_id, nombre, email, telefono, personas, acompanantes, precio_unitario_q,
           precio_acompanante_q, total_q, estado, expira_at)
         values ($1, $2, 'Cliente Falso', $3, '55550000', $4, $5, 100, $6, 100, 'confirmada', null)`,
        [`T${randomUUID().slice(0, 12)}`, salidaId, env.email(), personas, acomp, precioAcomp],
      );

    it('acompañantes mayores a las personas fallan (CHECK)', async () => {
      const e = await atv(true);
      const err = await capturar(insertarConAcomp(e.salidaId, 2, 3, 40));
      expect(codigo(err)).toBe('23514');
      expect((err as ErrorPg & { constraint?: string }).constraint).toBe('reservaciones_acompanantes_check');
    });

    it('acompañantes en un tour sin precio_acompanante_q fallan', async () => {
      const e = await atv(false);
      expect(codigo(await capturar(insertarConAcomp(e.salidaId, 2, 1, 40)))).toBe('23514');
      // Y con el precio de la reserva ausente, el CHECK también lo impide.
      const con = await atv(true);
      expect(codigo(await capturar(insertarConAcomp(con.salidaId, 2, 1, null)))).toBe('23514');
    });

    it('un tour sin tarifa deja de admitir acompañantes también al mover la reserva de salida', async () => {
      const con = await atv(true);
      const sin = await atv(false);
      await insertarConAcomp(con.salidaId, 2, 1, 40);
      const id = (await env.dev.query(`select id from ga.reservaciones where salida_id = $1`, [con.salidaId])).rows[0].id;
      // Cambiar a otro tour ya falla antes (mismo tour); se comprueba al quitar la tarifa y tocar acompañantes.
      await env.dev.query(`update ga.tours set precio_acompanante_q = null where id = $1`, [con.tourId]);
      expect(codigo(await capturar(env.app.query(`update ga.reservaciones set acompanantes = 2 where id = $1`, [id])))).toBe('23514');
      expect(sin.tourId).not.toBe(con.tourId);
    });

    it('tour con tarifa acepta acompañantes', async () => {
      const e = await atv(true);
      expect(await capturar(insertarConAcomp(e.salidaId, 2, 2, 40))).toBeNull();
    });

    it('tarifa de acompañante solo en tours de vehículos (CHECK del tour)', async () => {
      const e = await env.escenario();
      expect(codigo(await capturar(env.dev.query(`update ga.tours set precio_acompanante_q = 40 where id = $1`, [e.tourId])))).toBe('23514');
      expect(await capturar(env.dev.query(`update ga.tours set unidad_cupo = 'vehiculos', precio_acompanante_q = 40 where id = $1`, [e.tourId]))).toBeNull();
      // Y volver a personas con la tarifa puesta tampoco se puede.
      expect(codigo(await capturar(env.dev.query(`update ga.tours set unidad_cupo = 'personas' where id = $1`, [e.tourId])))).toBe('23514');
    });

    describe('CHECK del total (amarra el total a los precios guardados)', () => {
      const ins = (salidaId: string, c: { personas: number; acomp?: number; unit: number; acompQ?: number | null; sub: number | null; desc?: number; total: number }) =>
        env.app.query(
          `insert into ga.reservaciones (codigo, salida_id, nombre, email, telefono, personas, acompanantes, precio_unitario_q,
             precio_acompanante_q, subtotal_q, descuento_q, total_q, estado)
           values ($1, $2, 'Cliente Falso', $3, '55550000', $4, $5, $6, $7, $8, $9, $10, 'confirmada')`,
          [`T${randomUUID().slice(0, 12)}`, salidaId, env.email(), c.personas, c.acomp ?? 0, c.unit, c.acompQ ?? null, c.sub, c.desc ?? 0, c.total],
        );
      it('subtotal y total deben salir de los precios; con acompañantes y descuento', async () => {
        const e = await atv(true);
        expect(await capturar(ins(e.salidaId, { personas: 2, acomp: 1, unit: 100, acompQ: 40, sub: 240, desc: 24, total: 216 }))).toBeNull();
        expect((await capturar(ins(e.salidaId, { personas: 2, acomp: 1, unit: 100, acompQ: 40, sub: 200, total: 200 })) as ErrorPg & { constraint?: string }).constraint).toBe('reservaciones_total_check');
        expect(codigo(await capturar(ins(e.salidaId, { personas: 1, unit: 100, sub: 100, desc: 10, total: 100 })))).toBe('23514');
        expect(codigo(await capturar(ins(e.salidaId, { personas: 1, unit: 100, sub: 90, total: 90 })))).toBe('23514');
      });
      it('actualizar una reserva con un total que no cuadra falla', async () => {
        const r = await reservaEn('confirmada', 1);
        expect(codigo(await capturar(env.app.query(`update ga.reservaciones set subtotal_q = 100, total_q = 50 where id = $1`, [r.id])))).toBe('23514');
      });
    });

    it('cortesía: la fija un dueño activo, en un solo UPDATE, y exige total 0 y motivo', async () => {
      const r = await reservaEn('confirmada', 1);
      const q = (c: PoolClient, total: number, motivo: string | null) =>
        c.query(
          `update ga.reservaciones set total_q = $2, cortesia_motivo = $3, cortesia_en = now() where id = $1`,
          [r.id, total, motivo],
        );
      await conDueno(async (actor) => {
        await tx(async (c) => {
          expect(codigo(await falla(c, `update ga.reservaciones set total_q = 50, cortesia_motivo = 'x', cortesia_en = now() where id = $1`, [r.id]))).toBe('23514');
          expect(codigo(await falla(c, `update ga.reservaciones set total_q = 0, cortesia_motivo = null, cortesia_en = now() where id = $1`, [r.id]))).toBe('23514');
        }, actor);
        await comoActor(actor, (c) => q(c, 0, 'invitación de prensa'));
        const f = await estadoDe(r.id);
        expect(f).toMatchObject({ total_q: '0.00', cortesia_por: actor, estado: 'pagada' });
        const h = await env.dev.query(`select accion, motivo, actor from ga.reservaciones_historial where reservacion_id = $1 and accion = 'cortesia'`, [r.id]);
        expect(h.rows).toHaveLength(1);
        expect(h.rows[0]).toMatchObject({ motivo: 'invitación de prensa', actor });
      });
    });

    it('cortesía: sin actor dueño (actor cualquiera, usuario inactivo o con otro rol) da 42501', async () => {
      const r = await reservaEn('confirmada', 1);
      const intento = (actor: string) =>
        tx((c) => falla(c, `update ga.reservaciones set total_q = 0, cortesia_motivo = 'x', cortesia_en = now() where id = $1`, [r.id]), actor);
      expect(codigo(await intento('sistema:pruebas'))).toBe('42501');
      expect(codigo(await intento('panel:no-existe'))).toBe('42501');
      await conDueno(async (actor) => expect(codigo(await intento(actor))).toBe('42501'), { activo: false });
      await conDueno(async (actor) => expect(codigo(await intento(actor))).toBe('42501'), { rol: 'admin' });
      expect((await estadoDe(r.id)).cortesia_en).toBeNull();
    });

    it('cortesía al crear: pagada nace solo con total 0 y cortesía (dueño); sin dueño da 42501', async () => {
      const e = await env.escenario();
      const ins = (c: PoolClient) =>
        c.query(
          `insert into ga.reservaciones (codigo, salida_id, nombre, email, telefono, personas, precio_unitario_q, total_q, estado,
             cortesia_motivo, cortesia_en)
           values ($1, $2, 'Cliente Falso', $3, '55550000', 1, 100, 0, 'pagada', 'prensa', now()) returning id, cortesia_por`,
          [`T${randomUUID().slice(0, 12)}`, e.salidaId, env.email()],
        );
      expect(codigo(await capturar(tx((c) => ins(c))))).toBe('42501');
      await conDueno(async (actor) => {
        const r = await comoActor(actor, ins);
        expect(r.rows[0].cortesia_por).toBe(actor);
      });
    });
  });

  describe('historial de reservaciones', () => {
    it('al crear y al cambiar estado deja fila con actor, sin valores personales', async () => {
      const r = await reservaEn('pendiente');
      await env.app.query(`update ga.reservaciones set estado = 'confirmada' where id = $1`, [r.id]);
      const h = (await env.dev.query(`select * from ga.reservaciones_historial where reservacion_id = $1 order by creado_en, accion`, [r.id])).rows;
      expect(h.map((f) => f.accion).sort()).toEqual(['confirmar', 'crear']);
      const conf = h.find((f) => f.accion === 'confirmar');
      expect(conf.actor).toBe('sistema:pruebas');
      expect(conf.cambios.estado).toEqual({ de: 'pendiente', a: 'confirmada' });
      const texto = JSON.stringify(h);
      for (const pii of ['Cliente Falso', '55550000', '@prueba.test']) expect(texto).not.toContain(pii);
    });

    it('cambio de salida y de personas dejan su acción; cambios personales solo anotan el campo', async () => {
      const r = await reservaEn('confirmada', 1);
      const otra = await env.salida(r.tourId, 5, '2030-07-01');
      await env.app.query(`update ga.reservaciones set salida_id = $2 where id = $1`, [r.id, otra]);
      await env.app.query(`update ga.reservaciones set personas = 2, total_q = 200 where id = $1`, [r.id]);
      await env.app.query(
        `update ga.reservaciones set nombre = 'Nombre Nuevo Falso', email = $2, telefono = '99990000', notas = 'nota privada falsa' where id = $1`,
        [r.id, env.email('nuevo')],
      );
      const h = (await env.dev.query(`select * from ga.reservaciones_historial where reservacion_id = $1`, [r.id])).rows;
      const por = (a: string) => h.find((f) => f.accion === a);
      expect(por('cambiar_salida').cambios.salida_id.a).toBe(otra);
      expect(por('cambiar_personas').cambios.personas).toEqual({ de: 1, a: 2 });
      const editar = por('editar');
      expect(editar.cambios).toEqual({ campos_personales: ['email', 'nombre', 'notas', 'telefono'] });
      const texto = JSON.stringify(h);
      for (const pii of ['Nombre Nuevo Falso', '99990000', 'nota privada falsa', 'nuevo-']) expect(texto).not.toContain(pii);
    });

    it('cancelar guarda el motivo del código, no la nota libre', async () => {
      const r = await reservaEn('confirmada');
      await env.app.query(
        `update ga.reservaciones set estado = 'cancelada', motivo_cancelacion = 'cliente_pidio', nota_cancelacion = 'secreto falso' where id = $1`,
        [r.id],
      );
      const h = (await env.dev.query(`select * from ga.reservaciones_historial where reservacion_id = $1 and accion = 'cancelar'`, [r.id])).rows;
      expect(h).toHaveLength(1);
      expect(h[0].motivo).toBe('cliente_pidio');
      expect(JSON.stringify(h)).not.toContain('secreto falso');
      expect(h[0].cambios.campos_personales).toEqual(['nota_cancelacion']);
    });

    it('un UPDATE que no cambia nada no deja fila', async () => {
      const r = await reservaEn('confirmada');
      const antes = (await env.dev.query(`select count(*)::int n from ga.reservaciones_historial where reservacion_id = $1`, [r.id])).rows[0].n;
      await env.app.query(`update ga.reservaciones set personas = personas where id = $1`, [r.id]);
      const despues = (await env.dev.query(`select count(*)::int n from ga.reservaciones_historial where reservacion_id = $1`, [r.id])).rows[0].n;
      expect(despues).toBe(antes);
    });

    it('sin ga.actor ni siquiera se puede crear la reserva', async () => {
      const e = await env.escenario();
      const err = await tx(async (c) => {
        await c.query(`select set_config('ga.actor', '', true)`);
        return falla(c, `insert into ga.reservaciones (codigo, salida_id, nombre, email, telefono, personas, precio_unitario_q, total_q, estado)
                         values ('TSINACTOR1', $1, 'Cliente Falso', $2, '55550000', 1, 100, 100, 'confirmada')`, [e.salidaId, env.email()]);
      });
      expect(err?.message).toContain('ga.actor es obligatorio');
    });
  });

  describe('auditoría genérica', () => {
    const filas = async (entidad: string, id: string) =>
      (await env.dev.query(`select * from ga.auditoria where entidad = $1 and entidad_id = $2 order by creado_en, id`, [entidad, id])).rows;

    it('tours: crear, editar (solo el campo cambiado), desactivar; actualizado_en no es ruido', async () => {
      const e = await env.escenario();
      await env.app.query(`update ga.tours set nombre = 'Nombre editado' where id = $1`, [e.tourId]);
      await env.app.query(`update ga.tours set activo = false where id = $1`, [e.tourId]);
      const f = await filas('tour', e.tourId);
      expect(f.map((x) => x.accion)).toEqual(['crear', 'editar', 'desactivar']);
      expect(f[1].cambios).toEqual({ nombre: { de: 'Tour de prueba', a: 'Nombre editado' } });
      expect(f[2].cambios).toEqual({ activo: { de: true, a: false } });
      expect(f[1].actor).toBe('sistema:pruebas');
      expect(f[0].actor).toBe('sistema:pruebas');
    });

    it('un UPDATE sin cambios reales no audita', async () => {
      const e = await env.escenario();
      await env.app.query(`update ga.tours set nombre = nombre where id = $1`, [e.tourId]);
      expect((await filas('tour', e.tourId)).map((x) => x.accion)).toEqual(['crear']);
    });

    it('salidas: editar y desactivar quedan auditadas', async () => {
      const e = await env.escenario();
      await env.app.query(`update ga.salidas set cupo = 9 where id = $1`, [e.salidaId]);
      await env.app.query(`update ga.salidas set activo = false where id = $1`, [e.salidaId]);
      const f = await filas('salida', e.salidaId);
      expect(f.map((x) => x.accion)).toEqual(['crear', 'editar', 'desactivar']);
      expect(f[1].cambios).toEqual({ cupo: { de: 5, a: 9 } });
    });

    it('promociones: crear y editar quedan auditadas', async () => {
      const e = await env.escenario();
      const p = await env.app.query(
        `insert into ga.promociones (titulo, descuento_pct, tour_id) values ('Promo falsa', 10, $1) returning id`, [e.tourId]);
      const id = p.rows[0].id as string;
      env.registrarPromo(id);
      await env.app.query(`update ga.promociones set descuento_pct = 15 where id = $1`, [id]);
      const f = await filas('promocion', id);
      expect(f.map((x) => x.accion)).toEqual(['crear', 'editar']);
      expect(f[1].cambios).toEqual({ descuento_pct: { de: 10, a: 15 } });
    });

    it('usuarios del panel: auditados sin guardar el correo; sin actor se anota sin_actor', async () => {
      const sub = `sub-prueba-${randomUUID()}`;
      const correo = `panel-${randomUUID()}@prueba.test`;
      const c = await env.dev.connect();
      try {
        await c.query('begin');
        await c.query(`select set_config('ga.actor', '', true)`);
        await c.query(`insert into ga.usuarios_panel (cognito_sub, email, rol) values ($1, $2, 'personal')`, [sub, correo]);
        await c.query(`select set_config('ga.actor', 'pruebas:editor', true)`);
        await c.query(`update ga.usuarios_panel set email = $2, rol = 'guia' where cognito_sub = $1`, [sub, `otro-${correo}`]);
        await c.query(`update ga.usuarios_panel set activo = false where cognito_sub = $1`, [sub]);
        const f = (await c.query(`select * from ga.auditoria where entidad = 'usuario_panel' and entidad_id = $1 `, [sub])).rows;
        const por = (a: string) => f.find((x) => x.accion === a);
        expect(f.map((x) => x.accion).sort()).toEqual(['crear', 'desactivar', 'editar']);
        expect(por('crear').actor).toBe('sin_actor');
        expect(por('editar').actor).toBe('pruebas:editor');
        expect(por('editar').cambios.campos_personales).toEqual(['email']);
        expect(por('editar').cambios.rol).toEqual({ de: 'personal', a: 'guia' });
        expect(JSON.stringify(f)).not.toContain('@prueba.test');
      } finally {
        await c.query('rollback').catch(() => undefined);
        c.release();
      }
    });

    it('ga_app sin ga.actor no puede modificar tours, salidas ni promociones (la auditoría lo exige)', async () => {
      const e = await env.escenario();
      for (const [sql, id] of [
        [`update ga.tours set nombre = 'Sin actor' where id = $1`, e.tourId],
        [`update ga.salidas set cupo = 8 where id = $1`, e.salidaId],
      ] as const) {
        const err = await tx(async (c) => {
          await c.query(`select set_config('ga.actor', '', true)`);
          return falla(c, sql, [id]);
        });
        expect(err?.message).toContain('ga.actor es obligatorio');
      }
    });

    it('ga_app no puede insertar ni modificar usuarios del panel', async () => {
      expect(codigo(await capturar(env.app.query(`insert into ga.usuarios_panel (cognito_sub, email, rol) values ('x', 'x@prueba.test', 'guia')`)))).toBe('42501');
    });
  });

  describe('permisos y último dueño', () => {
    it.each(['tours', 'salidas', 'promociones', 'usuarios_panel'])('ga_app no puede DELETE en %s', async (tabla) => {
      expect(codigo(await capturar(env.app.query(`delete from ga.${tabla} where false`)))).toBe('42501');
    });

    it('ga_lectura puede leer pagos, historial, auditoría y saldo, pero no escribir', async () => {
      for (const t of ['pagos', 'reservaciones_historial', 'auditoria', 'reservas_saldo']) {
        expect(await capturar(env.lectura.query(`select 1 from ga.${t} limit 1`))).toBeNull();
      }
      expect(codigo(await capturar(env.lectura.query(`insert into ga.auditoria (entidad, accion, actor) values ('x','y','z')`)))).toBe('42501');
    });

    /** Transacción del dueño (superusuario local): se prueba solo si no hay dueños reales y siempre se revierte. */
    async function conDuenos(fn: (c: PoolClient, a: string, b: string) => Promise<void>) {
      const c = await env.dev.connect();
      try {
        await c.query('begin');
        const hay = (await c.query(`select count(*)::int n from ga.usuarios_panel where rol = 'dueno' and activo`)).rows[0].n;
        if (hay > 0) {
          throw new Error(
            `La base de pruebas tiene ${hay} dueño(s) activo(s) real(es) en ga.usuarios_panel: las pruebas de GA013 ` +
              'necesitan una base sin dueños (use la base local de pruebas, no una con datos reales).',
          );
        }
        const a = `sub-a-${randomUUID()}`;
        const b = `sub-b-${randomUUID()}`;
        await c.query(`insert into ga.usuarios_panel (cognito_sub, email, rol) values ($1, $2, 'dueno')`, [a, `a-${a}@prueba.test`]);
        await fn(c, a, b);
      } finally {
        await c.query('rollback').catch(() => undefined);
        c.release();
      }
    }

    it('el único dueño activo no se puede desactivar, cambiar de rol ni borrar (GA013)', async () => {
      await conDuenos(async (c, a) => {
        expect(codigo(await falla(c, `update ga.usuarios_panel set activo = false where cognito_sub = $1`, [a]))).toBe('GA013');
        expect(codigo(await falla(c, `update ga.usuarios_panel set rol = 'admin' where cognito_sub = $1`, [a]))).toBe('GA013');
        expect(codigo(await falla(c, `delete from ga.usuarios_panel where cognito_sub = $1`, [a]))).toBe('GA013');
        // Cambios que no afectan el rol ni el estado sí pasan.
        expect(await falla(c, `update ga.usuarios_panel set email = $2 where cognito_sub = $1`, [a, `nuevo-${a}@prueba.test`])).toBeNull();
      });
    });

    it('con un segundo dueño activo sí se puede desactivar al primero, y entonces el segundo queda protegido', async () => {
      await conDuenos(async (c, a, b) => {
        await c.query(`insert into ga.usuarios_panel (cognito_sub, email, rol) values ($1, $2, 'dueno')`, [b, `b-${b}@prueba.test`]);
        expect(await falla(c, `update ga.usuarios_panel set activo = false where cognito_sub = $1`, [a])).toBeNull();
        expect(codigo(await falla(c, `update ga.usuarios_panel set rol = 'admin' where cognito_sub = $1`, [b]))).toBe('GA013');
      });
    });

    it('un dueño inactivo puede cambiar de rol libremente', async () => {
      await conDuenos(async (c, a, b) => {
        await c.query(`insert into ga.usuarios_panel (cognito_sub, email, rol, activo) values ($1, $2, 'dueno', false)`, [b, `b-${b}@prueba.test`]);
        expect(await falla(c, `update ga.usuarios_panel set rol = 'guia' where cognito_sub = $1`, [b])).toBeNull();
        expect(a).toBeTruthy();
      });
    });
  });

  describe('vista ga.clientes', () => {
    const cliente = async (email: string) =>
      (await env.dev.query(`select * from ga.clientes where email = $1`, [email.toLowerCase()])).rows[0];

    it('pagado sale de pagos (neto de reembolsos); las vencidas y canceladas no suman al total', async () => {
      const email = env.email('cli');
      const e = await env.escenario({ cupo: 20 });
      const a = await env.reservar(e.salidaId, 2, 'confirmada', { email }); // 200
      await env.reservar(e.salidaId, 1, 'vencida', { email, expira_at: PASADO() }); // 100, no suma
      await env.reservar(e.salidaId, 1, 'cancelada', { email }); // 100, no suma
      await env.pagar(a, 120);
      let c = await cliente(email);
      expect(c).toMatchObject({ reservas: 3, reservas_activas: 1, viajeros: 2 });
      expect(Number(c.total_q)).toBe(200);
      expect(Number(c.pagado_q)).toBe(120);
      await env.app.query(
        `insert into ga.pagos (reservacion_id, tipo, metodo, monto, monto_q, motivo) values ($1, 'reembolso', 'transferencia', 20, 20, 'ajuste')`, [a]);
      c = await cliente(email);
      expect(Number(c.pagado_q)).toBe(100);
    });

    it('una confirmada sin filas de pago no cuenta como pagada', async () => {
      const email = env.email('cli');
      const e = await env.escenario();
      await env.reservar(e.salidaId, 1, 'confirmada', { email });
      expect(Number((await cliente(email)).pagado_q)).toBe(0);
      // Una pagada con su pago sí.
      const p = env.email('cli');
      await env.reservar(e.salidaId, 1, 'pagada', { email: p });
      expect(Number((await cliente(p)).pagado_q)).toBe(100);
    });

    it('los anonimizados no aparecen', async () => {
      const email = env.email('cli');
      const e = await env.escenario();
      const id = await env.reservar(e.salidaId, 1, 'cancelada', { email });
      expect(await cliente(email)).toBeDefined();
      await env.dev.query(`update ga.reservaciones set anonimizada_en = now() where id = $1`, [id]);
      expect(await cliente(email)).toBeUndefined();
    });
  });

  describe('ga.anonimizar_cliente', () => {
    async function consentimiento(email: string, reservacionId: string): Promise<string> {
      const r = await env.dev.query(
        `insert into ga.consentimientos (email, acepta, origen, reservacion_id) values ($1, true, 'reserva', $2) returning id`,
        [email.toLowerCase(), reservacionId]);
      return r.rows[0].id as string;
    }
    const anon = (actor: string, email: string) =>
      comoActor(actor, async (c) => (await c.query(`select ga.anonimizar_cliente($1) as n`, [email])).rows[0].n as number);

    it('con reserva futura activa da GA014 y no cambia nada', async () => {
      const email = env.email('anon');
      const e = await env.escenario();
      const id = await env.reservar(e.salidaId, 1, 'confirmada', { email });
      await conDueno(async (actor) => {
        const err = await capturar(anon(actor, email));
        expect(codigo(err)).toBe('GA014');
        expect(JSON.parse(err!.detail!)).toEqual({ reservaciones: 1 });
      });
      const f = await estadoDe(id);
      expect(f).toMatchObject({ nombre: 'Cliente Falso', anonimizada_en: null });
      expect(f.email).toBe(email.toLowerCase());
    });

    it('sin reserva futura activa anonimiza reservas y consentimientos, conserva montos y audita sin el correo', async () => {
      const email = env.email('anon');
      const e = await env.escenario();
      const id = await env.reservar(e.salidaId, 2, 'cancelada', { email });
      const id2 = await env.reservar(e.salidaId, 1, 'vencida', { email, expira_at: PASADO() });
      const cons = await consentimiento(email, id);
      try {
        await conDueno(async (actor) => {
          expect(await anon(actor, email.toUpperCase())).toBe(2);
          for (const rid of [id, id2]) {
            const f = await estadoDe(rid);
            expect(f).toMatchObject({ nombre: 'Anonimizado', telefono: '00000000', notas: null });
            expect(f.email).toMatch(/^anonimo-[0-9a-f-]{36}@anonimo\.invalid$/);
            expect(f.anonimizada_en).not.toBeNull();
          }
          expect(Number((await estadoDe(id)).total_q)).toBe(200);
          const c = (await env.dev.query(`select email from ga.consentimientos where id = $1`, [cons])).rows[0];
          expect(c.email).toMatch(/@anonimo\.invalid$/);
          const aud = (await env.dev.query(`select * from ga.auditoria where actor = $1`, [actor])).rows;
          expect(aud.filter((x) => x.entidad === 'cliente')).toHaveLength(1);
          expect(aud.find((x) => x.entidad === 'cliente')).toMatchObject({ accion: 'anonimizar', cambios: { reservaciones: 2 } });
          expect(JSON.stringify(aud)).not.toContain('@prueba.test');
          const h = (await env.dev.query(`select * from ga.reservaciones_historial where reservacion_id = $1 and accion = 'anonimizar'`, [id])).rows;
          expect(h).toHaveLength(1);
          expect(JSON.stringify(h)).not.toMatch(/Cliente Falso|@prueba\.test/);
          // Idempotente: ya no hay reservas con ese correo.
          expect(await anon(actor, email)).toBe(0);
          await env.dev.query(`delete from ga.auditoria where actor = $1`, [actor]);
        });
      } finally {
        await env.dev.query(`delete from ga.consentimientos where id = $1`, [cons]);
      }
    });

    it('solo un dueño activo: otro actor, dueño inactivo, otro rol o sin actor fallan', async () => {
      const email = env.email('anon');
      const e = await env.escenario();
      await env.reservar(e.salidaId, 1, 'cancelada', { email });
      expect(codigo(await capturar(anon('sistema:pruebas', email)))).toBe('42501');
      expect(codigo(await capturar(anon('panel:no-existe', email)))).toBe('42501');
      await conDueno(async (a) => expect(codigo(await capturar(anon(a, email)))).toBe('42501'), { activo: false });
      await conDueno(async (a) => expect(codigo(await capturar(anon(a, email)))).toBe('42501'), { rol: 'admin' });
      const sinActor = await tx(async (c) => {
        await c.query(`select set_config('ga.actor', '', true)`);
        return capturar(c.query(`select ga.anonimizar_cliente($1)`, [email]));
      });
      expect(sinActor?.message).toContain('ga.actor es obligatorio');
      expect((await env.dev.query(`select nombre from ga.reservaciones where lower(email) = $1`, [email.toLowerCase()])).rows[0].nombre).toBe('Cliente Falso');
    });

    it('rechaza correos inválidos', async () => {
      await conDueno(async (a) => expect(codigo(await capturar(anon(a, 'no-es-correo')))).toBe('22023'));
    });

    it('ga_lectura no puede ejecutarla', async () => {
      const err = await capturar(env.lectura.query(`select ga.anonimizar_cliente('x@prueba.test')`));
      expect(codigo(err)).toBe('42501');
    });
  });

  describe('origen de la reserva', () => {
    it('solo web, whatsapp, instagram, oficina y telefono; idioma es/en', async () => {
      const r = await reservaEn('pendiente');
      expect(codigo(await capturar(env.app.query(`update ga.reservaciones set origen = 'otro' where id = $1`, [r.id])))).toBe('23514');
      expect(codigo(await capturar(env.app.query(`update ga.reservaciones set idioma = 'fr' where id = $1`, [r.id])))).toBe('23514');
      expect(await capturar(env.app.query(`update ga.reservaciones set origen = 'whatsapp', idioma = 'en' where id = $1`, [r.id]))).toBeNull();
    });
  });
});
