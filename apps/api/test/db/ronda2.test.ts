import type { PoolClient } from 'pg';
import { describe, expect, it } from 'vitest';
import { capturar, Entorno, prepararSuite } from '../ayudas-db';

// Ronda 2: vencimiento con pausa nocturna, cierre por tour, salidas múltiples, rangos de config, motivo de
// cancelación, tope de descuento y permisos. Los cambios de configuración se hacen dentro de una transacción que
// siempre se revierte: los archivos de prueba corren en paralelo y la configuración es global.
describe('BD: ronda 2 (reglas por tour)', () => {
  const env = new Entorno();
  prepararSuite(env);

  async function enTx<T>(fn: (c: PoolClient) => Promise<T>, config: Record<string, number> = {}): Promise<T> {
    const c = await env.app.connect();
    try {
      await c.query('begin');
      for (const [k, v] of Object.entries(config)) {
        await c.query(`update ga.configuracion set valor = $2::jsonb where clave = $1`, [k, String(v)]);
      }
      return await fn(c);
    } finally {
      await c.query('rollback').catch(() => undefined);
      c.release();
    }
  }

  describe('ga.calcular_expira', () => {
    const VENTANA = { hora_inicio_atencion: 8, hora_fin_atencion: 20, horas_vencimiento_pendiente: 3 };
    // Guatemala es UTC-6 todo el año: 23:00 GT = 05:00Z del día siguiente.
    const expira = (desde: string, salidaId: string | null, cfg: Record<string, number> = VENTANA) =>
      enTx(async (c) => {
        const r = await c.query(`select ga.calcular_expira($1::timestamptz, $2::uuid) as e`, [desde, salidaId]);
        return (r.rows[0].e as Date).toISOString();
      }, cfg);

    it.each([
      ['23:00 GT cae fuera de horario: corre desde las 8 del día siguiente', '2030-06-16T05:00:00Z', '2030-06-16T17:00:00.000Z'],
      ['19:00 GT: 1 h hoy y 2 h mañana', '2030-06-16T01:00:00Z', '2030-06-16T16:00:00.000Z'],
      ['10:00 GT dentro del horario: +3 h corridas', '2030-06-15T16:00:00Z', '2030-06-15T19:00:00.000Z'],
      ['06:00 GT antes de abrir: cuenta desde las 8', '2030-06-15T12:00:00Z', '2030-06-15T17:00:00.000Z'],
      ['exactamente a la hora de cierre (20:00) no cuenta hoy', '2030-06-16T02:00:00Z', '2030-06-16T17:00:00.000Z'],
    ])('%s', async (_n, desde, esperado) => {
      expect(await expira(desde, null)).toBe(esperado);
    });

    it('nunca pasa del inicio de la salida', async () => {
      const { salidaId } = await env.escenario({ fecha: '2030-06-16', horaSalida: '09:00' });
      // sin tope daría 11:00 GT del 16; la salida es 09:00 GT = 15:00Z
      expect(await expira('2030-06-16T05:00:00Z', salidaId)).toBe('2030-06-16T15:00:00.000Z');
      // con la salida lejos no se recorta
      const lejos = await env.escenario({ fecha: '2030-06-20', horaSalida: '09:00' });
      expect(await expira('2030-06-16T05:00:00Z', lejos.salidaId)).toBe('2030-06-16T17:00:00.000Z');
    });

    it('usa salidas.hora si existe para el tope', async () => {
      const { salidaId } = await env.escenario({ fecha: '2030-06-16', horaSalida: '18:00' });
      await env.dev.query(`update ga.salidas set hora = '09:00' where id = $1`, [salidaId]);
      expect(await expira('2030-06-16T05:00:00Z', salidaId)).toBe('2030-06-16T15:00:00.000Z');
    });

    it.each([
      [20, 8],
      [8, 8],
    ])('ventana inválida (inicio %i >= fin %i): suma horas corridas', async (ini, fin) => {
      expect(
        await expira('2030-06-16T05:00:00Z', null, { hora_inicio_atencion: ini, hora_fin_atencion: fin, horas_vencimiento_pendiente: 3 }),
      ).toBe('2030-06-16T08:00:00.000Z');
    });

    it('ventana 0-24 equivale a sin pausa', async () => {
      expect(
        await expira('2030-06-16T05:00:00Z', null, { hora_inicio_atencion: 0, hora_fin_atencion: 24, horas_vencimiento_pendiente: 3 }),
      ).toBe('2030-06-16T08:00:00.000Z');
    });

    it('plazo largo abarca varios días de atención (30 h = 2 días de 12 h + 6 h)', async () => {
      // desde 10:00 GT: 10 h hoy, 12 h mañana, 8 h pasado → 16:00 GT del tercer día
      expect(
        await expira('2030-06-15T16:00:00Z', null, { hora_inicio_atencion: 8, hora_fin_atencion: 20, horas_vencimiento_pendiente: 30 }),
      ).toBe('2030-06-17T22:00:00.000Z');
    });

    it('el trigger fija expira_at con la pausa nocturna al insertar una pendiente', async () => {
      const { salidaId } = await env.escenario({ fecha: '2030-06-15' });
      const r = await enTx(async (c) => {
        const ahora = (await c.query(`select ga.calcular_expira(now(), $1) as e`, [salidaId])).rows[0].e as Date;
        const id = await env.reservar(salidaId, 1, 'pendiente', {}, c);
        const f = (await c.query(`select expira_at from ga.reservaciones where id = $1`, [id])).rows[0].expira_at as Date;
        return { ahora, f };
      }, VENTANA);
      expect(r.f.toISOString()).toBe(r.ahora.toISOString());
    });
  });

  describe('ga.cierre_reserva con cierre_hora_dia_anterior y salidas.hora', () => {
    const cierre = async (salidaId: string) =>
      (await env.app.query(`select ga.cierre_reserva($1) as c`, [salidaId])).rows[0].c as Date;

    it('cierre_hora_dia_anterior = 19:00 cierra 19:00 GT del día anterior (ignora horas de corte)', async () => {
      const { tourId, salidaId } = await env.escenario({ fecha: '2030-06-15', horaSalida: '08:00', horasCorte: 6 });
      await env.dev.query(`update ga.tours set cierre_hora_dia_anterior = '19:00' where id = $1`, [tourId]);
      // 14-jun 19:00 GT = 15-jun 01:00Z
      expect((await cierre(salidaId)).toISOString()).toBe('2030-06-15T01:00:00.000Z');
    });

    it('sin cierre_hora_dia_anterior usa horas de corte', async () => {
      const { salidaId } = await env.escenario({ fecha: '2030-06-15', horaSalida: '08:00', horasCorte: 6 });
      expect((await cierre(salidaId)).toISOString()).toBe('2030-06-15T08:00:00.000Z');
    });

    it('usa salidas.hora (y no la del tour) cuando existe', async () => {
      const { salidaId } = await env.escenario({ fecha: '2030-06-15', horaSalida: '08:00', horasCorte: 2 });
      await env.dev.query(`update ga.salidas set hora = '14:00' where id = $1`, [salidaId]);
      // 14:00 GT = 20:00Z, menos 2 h
      expect((await cierre(salidaId)).toISOString()).toBe('2030-06-15T18:00:00.000Z');
    });
  });

  describe('salidas múltiples por día', () => {
    const ins = (tourId: string, fecha: string, hora: string | null) =>
      env.app.query(`insert into ga.salidas (tour_id, fecha, cupo, hora) values ($1, $2, 5, $3)`, [tourId, fecha, hora]);

    it('mismo tour y fecha con horas distintas se permiten', async () => {
      const { tourId } = await env.escenario({ fecha: '2030-06-15' }); // ya tiene una salida sin hora
      expect(await capturar(ins(tourId, '2030-06-15', '08:00'))).toBeNull();
      expect(await capturar(ins(tourId, '2030-06-15', '14:00'))).toBeNull();
    });

    it('misma hora se rechaza (23505)', async () => {
      const { tourId } = await env.escenario({ fecha: '2030-06-15' });
      expect(await capturar(ins(tourId, '2030-06-15', '08:00'))).toBeNull();
      expect((await capturar(ins(tourId, '2030-06-15', '08:00')))?.code).toBe('23505');
    });

    it('dos salidas sin hora el mismo día se rechazan, y null equivale a 00:00', async () => {
      const { tourId } = await env.escenario({ fecha: '2030-06-15' }); // sin hora
      expect((await capturar(ins(tourId, '2030-06-15', null)))?.code).toBe('23505');
      expect((await capturar(ins(tourId, '2030-06-15', '00:00')))?.code).toBe('23505');
    });

    it('mismo horario en otro día u otro tour se permite', async () => {
      const a = await env.escenario({ fecha: '2030-06-15' });
      const b = await env.escenario({ fecha: '2030-06-15' });
      expect(await capturar(ins(a.tourId, '2030-06-15', '08:00'))).toBeNull();
      expect(await capturar(ins(a.tourId, '2030-06-16', '08:00'))).toBeNull();
      expect(await capturar(ins(b.tourId, '2030-06-15', '08:00'))).toBeNull();
    });
  });

  describe('rangos de configuración nuevos y columnas de tours', () => {
    const intentar = (clave: string, v: string) =>
      enTx((c) => capturar(c.query(`update ga.configuracion set valor = $2::jsonb where clave = $1`, [clave, v])));

    it.each([
      ['hora_inicio_atencion', '0'], ['hora_inicio_atencion', '23'],
      ['hora_fin_atencion', '1'], ['hora_fin_atencion', '24'],
      ['pct_anticipo_defecto', '0'], ['pct_anticipo_defecto', '100'],
      ['pct_max_descuento_codigo', '0'], ['pct_max_descuento_codigo', '100'],
    ])('%s = %s es válido', async (clave, v) => {
      expect(await intentar(clave, v)).toBeNull();
    });

    it.each([
      ['hora_inicio_atencion', '-1'], ['hora_inicio_atencion', '24'],
      ['hora_fin_atencion', '0'], ['hora_fin_atencion', '25'],
      ['pct_anticipo_defecto', '101'], ['pct_anticipo_defecto', '-1'],
      ['pct_max_descuento_codigo', '101'], ['pct_max_descuento_codigo', '-5'],
      ['pct_anticipo_defecto', '12.5'], ['pct_anticipo_defecto', '"25"'],
    ])('%s = %s se rechaza (23514)', async (clave, v) => {
      expect((await intentar(clave, v))?.code).toBe('23514');
    });

    it('los valores decididos por la agencia quedaron aplicados', async () => {
      const r = await env.app.query(`select clave, valor from ga.configuracion where clave in ('horas_vencimiento_pendiente', 'hora_inicio_atencion', 'hora_fin_atencion', 'pct_anticipo_defecto', 'pct_max_descuento_codigo')`);
      const m = Object.fromEntries(r.rows.map((x) => [x.clave, x.valor]));
      expect(m).toMatchObject({ hora_inicio_atencion: 8, hora_fin_atencion: 20, pct_anticipo_defecto: 25, pct_max_descuento_codigo: 50 });
    });

    it('tours.max_personas_web: 1..30', async () => {
      const { tourId } = await env.escenario();
      const set = (v: number | null) => env.app.query(`update ga.tours set max_personas_web = $2 where id = $1`, [tourId, v]);
      for (const v of [1, 30, null]) expect(await capturar(set(v))).toBeNull();
      for (const v of [0, 31, -1]) expect((await capturar(set(v)))?.code).toBe('23514');
    });

    it('tours.pct_anticipo: 0..100', async () => {
      const { tourId } = await env.escenario();
      const set = (v: number | null) => env.app.query(`update ga.tours set pct_anticipo = $2 where id = $1`, [tourId, v]);
      for (const v of [0, 100, 30.5, null]) expect(await capturar(set(v))).toBeNull();
      for (const v of [-0.01, 100.01]) expect((await capturar(set(v)))?.code).toBe('23514');
    });
  });

  describe('motivo de cancelación', () => {
    // La reservación nace pendiente y se cancela con un UPDATE (ahí aplican el trigger de estado y los CHECK de motivo).
    const insertar = async (salidaId: string, motivo: string | null, nota: string | null, estado = 'cancelada') => {
      const r = await env.app.query(
        `insert into ga.reservaciones (codigo, salida_id, nombre, email, telefono, personas, precio_unitario_q, total_q, estado, expira_at)
         values ($1, $2, 'Cliente Falso', $3, '55550000', 1, 100, 100, 'pendiente', now() + interval '1 hour') returning id`,
        [`T${Math.random().toString(16).slice(2, 14)}`, salidaId, env.email()],
      );
      if (estado === 'pendiente') return;
      await env.app.query(
        `update ga.reservaciones set estado = $2, motivo_cancelacion = $3, nota_cancelacion = $4 where id = $1`,
        [r.rows[0].id, estado, motivo, nota],
      );
    };

    it('cancelada sin motivo se rechaza', async () => {
      const { salidaId } = await env.escenario();
      const e = await capturar(insertar(salidaId, null, null));
      expect(e?.code).toBe('GA007'); // el trigger de estado exige el motivo antes que el CHECK
    });

    it('cancelar una existente sin motivo se rechaza; con motivo pasa', async () => {
      const { salidaId } = await env.escenario();
      const id = await env.reservar(salidaId, 1, 'confirmada');
      const e = await capturar(env.app.query(`update ga.reservaciones set estado = 'cancelada' where id = $1`, [id]));
      expect(e?.code).toBe('GA007'); // el trigger de estado exige el motivo antes que el CHECK
      expect(await capturar(env.app.query(`update ga.reservaciones set estado = 'cancelada', motivo_cancelacion = 'no_pago' where id = $1`, [id]))).toBeNull();
    });

    it("motivo 'otro' sin nota se rechaza; con nota pasa", async () => {
      const { salidaId } = await env.escenario();
      const e = await capturar(insertar(salidaId, 'otro', null));
      expect(e?.code).toBe('23514');
      expect(e?.message).toContain('reservaciones_motivo_otro_check');
      expect(await capturar(insertar(salidaId, 'otro', 'El cliente cambió de planes'))).toBeNull();
    });

    it('motivo fuera de la lista se rechaza', async () => {
      const { salidaId } = await env.escenario();
      const e = await capturar(insertar(salidaId, 'porque_si', null));
      expect(e?.code).toBe('23514');
      expect(e?.message).toContain('reservaciones_motivo_cancelacion_check');
    });

    it.each(['cliente_pidio', 'no_pago', 'clima_volcan', 'agencia_cancelo', 'duplicada', 'falsa'])('motivo %s es válido', async (m) => {
      const { salidaId } = await env.escenario();
      expect(await capturar(insertar(salidaId, m, null))).toBeNull();
    });

    it('nota de más de 500 caracteres se rechaza', async () => {
      const { salidaId } = await env.escenario();
      expect((await capturar(insertar(salidaId, 'otro', 'x'.repeat(501))))?.code).toBe('23514');
      expect(await capturar(insertar(salidaId, 'otro', 'x'.repeat(500)))).toBeNull();
    });

    it('una pendiente no necesita motivo', async () => {
      const { salidaId } = await env.escenario();
      expect(await capturar(insertar(salidaId, null, null, 'pendiente'))).toBeNull();
    });
  });

  describe('tope de descuento de códigos (GA005)', () => {
    const nuevaPromo = (c: { query: PoolClient['query'] }, pct: number) =>
      c.query(`insert into ga.promociones (titulo, codigo, descuento_pct, aplica_todos) values ('Promo falsa', $1, $2, true) returning id`, [
        `R${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
        pct,
      ]);

    it('descuento > tope → GA005 con el máximo en el detalle; = tope pasa', async () => {
      await enTx(async (c) => {
        const tope = Number((await c.query(`select ga.config_int('pct_max_descuento_codigo') t`)).rows[0].t);
        expect(tope).toBe(50);
        expect(await capturar(nuevaPromo(c, tope))).toBeNull();
        await c.query('savepoint s');
        const e = await capturar(nuevaPromo(c, tope + 1));
        expect(e?.code).toBe('GA005');
        expect(e?.message).toBe('GA_DESCUENTO_EXCEDE_TOPE');
        expect(JSON.parse(e?.detail ?? '{}')).toEqual({ max: tope });
      });
    });

    it('al bajar el tope a 30, una promo nueva de 40 falla y una de 30 pasa', async () => {
      await enTx(async (c) => {
        expect(await capturar(nuevaPromo(c, 30))).toBeNull();
        expect((await capturar(nuevaPromo(c, 40)))?.code).toBe('GA005');
      }, { pct_max_descuento_codigo: 30 });
    });

    it('también aplica al editar el descuento de una promo existente', async () => {
      await enTx(async (c) => {
        const id = (await nuevaPromo(c, 20)).rows[0].id as string;
        await c.query('savepoint s');
        const e = await capturar(c.query(`update ga.promociones set descuento_pct = 51 where id = $1`, [id]));
        expect(e?.code).toBe('GA005');
        await c.query('rollback to savepoint s');
        expect(await capturar(c.query(`update ga.promociones set descuento_pct = 50 where id = $1`, [id]))).toBeNull();
      });
    });

    it('una promo activa sobre el tope no se puede tocar (cualquier update la revalida)', async () => {
      await enTx(async (c) => {
        const id = (await nuevaPromo(c, 40)).rows[0].id as string;
        await c.query(`update ga.configuracion set valor = '30' where clave = 'pct_max_descuento_codigo'`);
        await c.query('savepoint s');
        expect((await capturar(c.query(`update ga.promociones set titulo = 'Otro título' where id = $1`, [id])))?.code).toBe('GA005');
        await c.query('rollback to savepoint s');
        // desactivada sí se puede editar
        expect(await capturar(c.query(`update ga.promociones set activo = false where id = $1`, [id]))).toBeNull();
        expect(await capturar(c.query(`update ga.promociones set titulo = 'Otro título' where id = $1`, [id]))).toBeNull();
      });
    });

    it('reactivar una promo inactiva por encima del tope da GA005; bajo el tope se reactiva', async () => {
      await enTx(async (c) => {
        const id = (await nuevaPromo(c, 40)).rows[0].id as string;
        await c.query(`update ga.promociones set activo = false where id = $1`, [id]);
        await c.query(`update ga.configuracion set valor = '30' where clave = 'pct_max_descuento_codigo'`);
        await c.query('savepoint s');
        expect((await capturar(c.query(`update ga.promociones set activo = true where id = $1`, [id])))?.code).toBe('GA005');
        await c.query('rollback to savepoint s');
        await c.query(`update ga.promociones set descuento_pct = 30 where id = $1`, [id]);
        expect(await capturar(c.query(`update ga.promociones set activo = true where id = $1`, [id]))).toBeNull();
      });
    });

    it('insertar una promo inactiva sobre el tope se permite', async () => {
      await enTx(async (c) => {
        const r = await capturar(c.query(`insert into ga.promociones (titulo, codigo, descuento_pct, aplica_todos, activo) values ('Promo falsa', 'INACT1', 90, true, false)`));
        expect(r).toBeNull();
      });
    });
  });

  describe('plazo de pendientes (expira_at)', () => {
    const VENT = { hora_inicio_atencion: 0, hora_fin_atencion: 24, horas_vencimiento_pendiente: 3 };
    const manual = (c: PoolClient) => c.query(`select set_config('ga.permitir_plazo_manual', 'on', true)`);
    const leer = async (c: PoolClient, id: string) =>
      (await c.query(`select extract(epoch from (expira_at - now()))::float8 / 3600 as h from ga.reservaciones where id = $1`, [id])).rows[0].h as number;

    it('un expira_at explícito en el INSERT se ignora y se usa calcular_expira', async () => {
      const { salidaId } = await env.escenario({ fecha: '2030-06-15' });
      await enTx(async (c) => {
        // INSERT directo sin la GUC (env.reservar la activa cuando se le da expira_at)
        const id = (await c.query(
          `insert into ga.reservaciones (codigo, salida_id, nombre, email, telefono, personas, precio_unitario_q, total_q, estado, expira_at)
           values ($1, $2, 'Cliente Falso', $3, '55550000', 1, 100, 100, 'pendiente', now() + interval '1 hour') returning id`,
          [`T${Math.random().toString(16).slice(2, 14)}`, salidaId, env.email()],
        )).rows[0].id as string;
        expect(await leer(c, id)).toBeCloseTo(3, 3);
      }, VENT);
    });

    it("con ga.permitir_plazo_manual = 'on' se respeta el explícito", async () => {
      const { salidaId } = await env.escenario({ fecha: '2030-06-15' });
      await enTx(async (c) => {
        await manual(c);
        const id = await env.reservar(salidaId, 1, 'pendiente', { expira_at: new Date(Date.now() + 3600_000).toISOString() }, c);
        expect(await leer(c, id)).toBeCloseTo(1, 1);
      }, VENT);
    });

    it('con la GUC activa, pasar de now() + 168 h se rechaza en INSERT y en UPDATE', async () => {
      const { salidaId } = await env.escenario({ fecha: '2030-06-15' });
      await enTx(async (c) => {
        await manual(c);
        const lejos = new Date(Date.now() + 169 * 3600_000).toISOString();
        const e = await capturar(env.reservar(salidaId, 1, 'pendiente', { expira_at: lejos }, c));
        expect(e?.message).toContain('168 horas');
        await c.query('rollback').catch(() => undefined);
      }, VENT);
      await enTx(async (c) => {
        await manual(c);
        const id = await env.reservar(salidaId, 1, 'pendiente', {}, c);
        const e = await capturar(c.query(`update ga.reservaciones set expira_at = now() + interval '169 hours' where id = $1`, [id]));
        expect(e?.message).toContain('168 horas');
      }, VENT);
    });

    it('con la GUC activa, pasar del inicio de la salida se rechaza en INSERT y en UPDATE', async () => {
      const { tourId } = await env.escenario({ fecha: '2030-06-15' });
      const sid = (await env.dev.query(
        `insert into ga.salidas (tour_id, fecha, cupo, hora) values ($1, ga.hoy_gt() + 1, 5, '10:00') returning id`, [tourId])).rows[0].id as string;
      // inicio = mañana 10:00 GT; una hora después queda dentro de 168 h pero pasa del inicio
      await enTx(async (c) => {
        await manual(c);
        const despues = (await c.query(`select ((ga.hoy_gt() + 1 + time '11:00') at time zone 'America/Guatemala') as t`)).rows[0].t as Date;
        const e = await capturar(env.reservar(sid, 1, 'pendiente', { expira_at: despues.toISOString() }, c));
        expect(e?.message).toContain('inicio de la salida');
      }, VENT);
      await enTx(async (c) => {
        await manual(c);
        const id = await env.reservar(sid, 1, 'pendiente', {}, c);
        const e = await capturar(c.query(
          `update ga.reservaciones set expira_at = ((ga.hoy_gt() + 1 + time '11:00') at time zone 'America/Guatemala') where id = $1`, [id]));
        expect(e?.message).toContain('inicio de la salida');
      }, VENT);
    });
  });

  describe('anticipo en reservaciones y hora de salida', () => {
    it('anticipo_q no puede superar total_q; 0 y = total pasan', async () => {
      const { salidaId } = await env.escenario();
      const id = await env.reservar(salidaId, 1, 'confirmada'); // total 100
      const set = (a: number) => env.app.query(`update ga.reservaciones set pct_anticipo = 50, anticipo_q = $2 where id = $1`, [id, a]);
      const e = await capturar(set(100.01));
      expect(e?.code).toBe('23514');
      expect(e?.message).toContain('reservaciones_anticipo_q_check');
      expect(await capturar(set(100))).toBeNull();
      expect(await capturar(set(0))).toBeNull();
    });

    it('pct_anticipo y anticipo_q: los dos null o los dos con valor', async () => {
      const { salidaId } = await env.escenario();
      const id = await env.reservar(salidaId, 1, 'confirmada');
      const q = (sets: string) => env.app.query(`update ga.reservaciones set ${sets} where id = $1`, [id]);
      for (const sets of ['pct_anticipo = 30', 'anticipo_q = 30']) {
        const e = await capturar(q(sets));
        expect(e?.code, sets).toBe('23514');
        expect(e?.message).toContain('reservaciones_anticipo_par_check');
      }
      expect(await capturar(q('pct_anticipo = 30, anticipo_q = 30'))).toBeNull();
      expect((await capturar(q('pct_anticipo = null')))?.code).toBe('23514');
      expect(await capturar(q('pct_anticipo = null, anticipo_q = null'))).toBeNull();
    });

    it('fijar_hora_salida: hora null hereda la del tour, o 00:00 si el tour no tiene', async () => {
      const a = await env.escenario({ fecha: '2030-06-15', horaSalida: '08:15' });
      const b = await env.escenario({ fecha: '2030-06-15' });
      const h = async (id: string) => (await env.dev.query(`select hora::text h from ga.salidas where id = $1`, [id])).rows[0].h;
      expect(await h(a.salidaId)).toBe('08:15:00');
      expect(await h(b.salidaId)).toBe('00:00:00');
      const otra = (await env.dev.query(`insert into ga.salidas (tour_id, fecha, cupo, hora) values ($1, '2030-06-17', 5, '12:00') returning id`, [a.tourId])).rows[0].id;
      expect(await h(otra)).toBe('12:00:00');
      // poner la hora en null al actualizar vuelve a heredar; no queda null
      await env.dev.query(`update ga.salidas set hora = null where id = $1`, [otra]);
      expect(await h(otra)).toBe('08:15:00');
    });

    it('cambiar tours.hora_salida no modifica las salidas existentes', async () => {
      const { tourId, salidaId } = await env.escenario({ fecha: '2030-06-15', horaSalida: '08:00' });
      await env.dev.query(`update ga.tours set hora_salida = '15:00' where id = $1`, [tourId]);
      expect((await env.dev.query(`select hora::text h from ga.salidas where id = $1`, [salidaId])).rows[0].h).toBe('08:00:00');
      // una salida nueva sí hereda la nueva hora
      const n = (await env.dev.query(`insert into ga.salidas (tour_id, fecha, cupo) values ($1, '2030-06-16', 5) returning hora::text h`, [tourId])).rows[0].h;
      expect(n).toBe('15:00:00');
    });
  });

  describe('permisos sobre las columnas nuevas', () => {
    it('ga_app inserta y actualiza necesita_factura, pct_anticipo, anticipo_q y motivo/nota', async () => {
      const { salidaId } = await env.escenario();
      const id = await env.reservar(salidaId, 1, 'confirmada');
      await env.app.query(`update ga.reservaciones set necesita_factura = true, pct_anticipo = 30, anticipo_q = 30.00 where id = $1`, [id]);
      await env.app.query(
        `update ga.reservaciones set estado = 'cancelada', motivo_cancelacion = 'otro', nota_cancelacion = 'Nota falsa' where id = $1`,
        [id],
      );
      const f = (await env.dev.query(`select necesita_factura, pct_anticipo, anticipo_q, motivo_cancelacion, nota_cancelacion from ga.reservaciones where id = $1`, [id])).rows[0];
      expect(f).toEqual({ necesita_factura: true, pct_anticipo: '30.00', anticipo_q: '30.00', motivo_cancelacion: 'otro', nota_cancelacion: 'Nota falsa' });
    });

    it('ga_app edita las columnas nuevas de tours y salidas', async () => {
      const { tourId, salidaId } = await env.escenario();
      await env.app.query(`update ga.tours set max_personas_web = 5, pct_anticipo = 10, cierre_hora_dia_anterior = '19:00' where id = $1`, [tourId]);
      await env.app.query(`update ga.salidas set hora = '07:30' where id = $1`, [salidaId]);
    });

    it('ga_app sigue sin DELETE en reservaciones; ga_lectura no escribe nada nuevo', async () => {
      const { tourId, salidaId } = await env.escenario();
      const id = await env.reservar(salidaId, 1, 'confirmada');
      expect((await capturar(env.app.query(`delete from ga.reservaciones where id = $1`, [id])))?.code).toBe('42501');
      const l = env.lectura;
      expect((await capturar(l.query(`update ga.reservaciones set necesita_factura = true where id = $1`, [id])))?.code).toBe('42501');
      expect((await capturar(l.query(`update ga.reservaciones set motivo_cancelacion = 'falsa' where id = $1`, [id])))?.code).toBe('42501');
      expect((await capturar(l.query(`update ga.tours set pct_anticipo = 0 where id = $1`, [tourId])))?.code).toBe('42501');
      expect((await capturar(l.query(`update ga.salidas set hora = '09:00' where id = $1`, [salidaId])))?.code).toBe('42501');
    });

    it('ga_lectura lee las columnas nuevas y puede ejecutar calcular_expira; ga_app no puede cambiar la configuración fuera de valor', async () => {
      const { salidaId } = await env.escenario();
      await env.lectura.query(`select necesita_factura, pct_anticipo, anticipo_q, motivo_cancelacion, nota_cancelacion from ga.reservaciones limit 1`);
      await env.lectura.query(`select max_personas_web, pct_anticipo, cierre_hora_dia_anterior from ga.tours limit 1`);
      await env.lectura.query(`select hora from ga.salidas limit 1`);
      expect(await capturar(env.lectura.query(`select ga.calcular_expira(now(), $1)`, [salidaId]))).toBeNull();
      expect((await capturar(env.app.query(`update ga.configuracion set clave = 'otra' where clave = 'pct_anticipo_defecto'`)))?.code).toBe('42501');
    });

    it('ga.validar_tope_descuento no se ejecuta directamente (ni siquiera ga_app)', async () => {
      expect((await capturar(env.app.query(`select ga.validar_tope_descuento()`)))?.code).toBe('42501');
    });
  });
});
