import { describe, expect, it } from 'vitest';
import {
  accionesDisponibles, avisoCambioSalida, avisoCancelacion, crearGestorClave, cuerpoPago, esDesfase, estadoEfectivo,
  avisoExcedente, hoyGT, huellaPago, maxPersonas, monedaForzada, totalEstimado, pagoAnulable, resumenCambios, type FormPago, type PagoPanel,
} from './logica';

const base = { pagado_neto_q: 0, cortesia: null, pagos: [] as { tipo: string }[] };
const fmt = (n: number) => `Q${n}`;

describe('estadoEfectivo', () => {
  it('pendiente vencida se muestra vencida', () => {
    expect(estadoEfectivo('pendiente', '2026-01-01T00:00:00Z', Date.parse('2026-01-02T00:00:00Z'))).toBe('vencida');
    expect(estadoEfectivo('pendiente', '2026-01-03T00:00:00Z', Date.parse('2026-01-02T00:00:00Z'))).toBe('pendiente');
    expect(estadoEfectivo('confirmada', '2020-01-01T00:00:00Z')).toBe('confirmada');
  });
});

describe('accionesDisponibles', () => {
  it('confirmada: personal puede casi todo menos cortesía, reembolso y anular', () => {
    const a = accionesDisponibles({ ...base, estado: 'confirmada' }, 'personal');
    expect(a).toMatchObject({ confirmar: false, cancelar: true, cambiarSalida: true, personas: true, pago: true, cortesia: false, reembolso: false, anularPago: false });
  });
  it('pendiente y vencida se confirman; no admiten pagos', () => {
    for (const estado of ['pendiente', 'vencida'] as const) {
      const a = accionesDisponibles({ ...base, estado }, 'admin');
      expect(a.confirmar).toBe(true);
      expect(a.pago).toBe(false);
    }
  });
  it('cancelada solo se reactiva', () => {
    const a = accionesDisponibles({ ...base, estado: 'cancelada' }, 'dueno');
    expect(a).toMatchObject({ reactivar: true, cancelar: false, confirmar: false, cambiarSalida: false, personas: false, pago: false, cortesia: false });
  });
  it('cortesía solo para dueño, sin pagos y sin cortesía previa', () => {
    expect(accionesDisponibles({ ...base, estado: 'confirmada' }, 'dueno').cortesia).toBe(true);
    expect(accionesDisponibles({ ...base, estado: 'confirmada' }, 'admin').cortesia).toBe(false);
    expect(accionesDisponibles({ ...base, estado: 'confirmada', pagos: [{ tipo: 'pago' }] }, 'dueno').cortesia).toBe(false);
    expect(accionesDisponibles({ ...base, estado: 'pagada', cortesia: { motivo: 'x' } }, 'dueno')).toMatchObject({ cortesia: false, personas: false });
  });
  it('reembolso solo admin+ y con dinero pagado', () => {
    expect(accionesDisponibles({ ...base, estado: 'cancelada', pagado_neto_q: 100 }, 'admin').reembolso).toBe(true);
    expect(accionesDisponibles({ ...base, estado: 'cancelada', pagado_neto_q: 0 }, 'admin').reembolso).toBe(false);
    expect(accionesDisponibles({ ...base, estado: 'cancelada', pagado_neto_q: 100 }, 'personal').reembolso).toBe(false);
  });
  it('guía o sin rol: nada', () => {
    expect(Object.values(accionesDisponibles({ ...base, estado: 'confirmada' }, 'guia')).some(Boolean)).toBe(false);
    expect(Object.values(accionesDisponibles({ ...base, estado: 'confirmada' }, null)).some(Boolean)).toBe(false);
  });
});

describe('pagoAnulable', () => {
  const pago = (o: Partial<PagoPanel>): PagoPanel => ({ id: 'p1', tipo: 'pago', anula_pago_id: null, metodo: 'efectivo_q', moneda: 'GTQ', monto: 1, tipo_cambio: null, monto_q: 1, referencia: null, recibido_el: '2026-01-01', motivo: null, registrado_por: 'x', creado_en: '', ...o });
  it('no anula reembolsos, anulaciones ni pagos ya anulados', () => {
    const p = pago({});
    expect(pagoAnulable(p, [p])).toBe(true);
    expect(pagoAnulable(p, [p, pago({ id: 'a1', tipo: 'anulacion', anula_pago_id: 'p1' })])).toBe(false);
    expect(pagoAnulable(pago({ tipo: 'reembolso' }), [])).toBe(false);
  });
});

describe('cuerpoPago', () => {
  const hoy = '2026-12-22';
  const f = (o: Partial<FormPago> = {}): FormPago => ({ metodo: 'transferencia', moneda: 'GTQ', monto: '325', tipoCambio: '', referencia: '', recibidoEl: hoy, ...o });
  it('GTQ: sin tipo de cambio ni referencia vacía', () => {
    expect(cuerpoPago(f(), hoy)).toEqual({ ok: true, cuerpo: { metodo: 'transferencia', moneda: 'GTQ', monto: 325, recibido_el: hoy } });
  });
  it('GTQ ignora un tipo de cambio sobrante', () => {
    const r = cuerpoPago(f({ tipoCambio: '7.7' }), hoy);
    expect(r.ok && 'tipo_cambio' in r.cuerpo).toBe(false);
  });
  it('USD exige tipo de cambio y lo manda; acepta coma decimal', () => {
    expect(cuerpoPago(f({ moneda: 'USD' }), hoy)).toMatchObject({ ok: false });
    const r = cuerpoPago(f({ moneda: 'USD', monto: '40,50', tipoCambio: '7.7', referencia: ' recibo 9 ' }), hoy);
    expect(r).toEqual({ ok: true, cuerpo: { metodo: 'transferencia', moneda: 'USD', monto: 40.5, tipo_cambio: 7.7, referencia: 'recibo 9', recibido_el: hoy } });
  });
  it('el método fuerza la moneda', () => {
    expect(monedaForzada('efectivo_usd')).toBe('USD');
    expect(monedaForzada('efectivo_q')).toBe('GTQ');
    expect(monedaForzada('deposito')).toBeNull();
    const r = cuerpoPago(f({ metodo: 'efectivo_usd', moneda: 'GTQ', tipoCambio: '7.5' }), hoy);
    expect(r.ok && r.cuerpo.moneda).toBe('USD');
  });
  it('valida monto, decimales y fechas', () => {
    expect(cuerpoPago(f({ monto: '0' }), hoy).ok).toBe(false);
    expect(cuerpoPago(f({ monto: 'abc' }), hoy).ok).toBe(false);
    expect(cuerpoPago(f({ monto: '1.234' }), hoy).ok).toBe(false);
    expect(cuerpoPago(f({ recibidoEl: '2026-12-23' }), hoy).ok).toBe(false);
    expect(cuerpoPago(f({ recibidoEl: '2026-11-01' }), hoy).ok).toBe(false);
    expect(cuerpoPago(f({ recibidoEl: '2026-11-22' }), hoy).ok).toBe(true);
    expect(cuerpoPago(f({ recibidoEl: '' }), hoy).ok).toBe(false);
  });
  it('confirmar_excedente solo cuando se pide', () => {
    const r = cuerpoPago(f(), hoy, true);
    expect(r.ok && r.cuerpo.confirmar_excedente).toBe(true);
  });
});

describe('clave de idempotencia', () => {
  it('se reutiliza con los mismos datos (incluido confirmar excedente) y cambia si se editan', () => {
    let n = 0;
    const clave = crearGestorClave(() => `k${++n}`);
    const a = cuerpoPago({ metodo: 'deposito', moneda: 'GTQ', monto: '10', tipoCambio: '', referencia: '', recibidoEl: '2026-12-22' }, '2026-12-22');
    const b = cuerpoPago({ metodo: 'deposito', moneda: 'GTQ', monto: '10', tipoCambio: '', referencia: '', recibidoEl: '2026-12-22' }, '2026-12-22', true);
    const c = cuerpoPago({ metodo: 'deposito', moneda: 'GTQ', monto: '11', tipoCambio: '', referencia: '', recibidoEl: '2026-12-22' }, '2026-12-22');
    if (!a.ok || !b.ok || !c.ok) throw new Error('inválido');
    expect(clave(huellaPago(a.cuerpo))).toBe('k1');
    expect(clave(huellaPago(b.cuerpo))).toBe('k1');
    expect(clave(huellaPago(c.cuerpo))).toBe('k2');
  });
});

describe('misceláneos', () => {
  it('hoyGT usa la zona de Guatemala', () => {
    expect(hoyGT(new Date('2026-12-22T03:00:00Z'))).toBe('2026-12-21');
    expect(hoyGT(new Date('2026-12-22T07:00:00Z'))).toBe('2026-12-22');
  });
  it('esDesfase', () => {
    expect(esDesfase('GA_CONFLICTO_VERSION')).toBe(true);
    expect(esDesfase('GA_TRANSICION_INVALIDA')).toBe(true);
    expect(esDesfase('GA_CUPO_INSUFICIENTE')).toBe(false);
  });
  it('avisos de cambio de salida', () => {
    const t = avisoCambioSalida({ cambio_tardio: true, cambios_previos: 2, precio_salida_destino_q: 700, precio_unitario_q: 650 }, fmt);
    expect(t).toContain('menos de 48');
    expect(t).toContain('2 cambios');
    expect(t).toContain('conserva su precio (Q650)');
    expect(avisoCambioSalida({ cambio_tardio: false, cambios_previos: 0, precio_unitario_q: 650 }, fmt)).toBe('Salida cambiada.');
  });
  it('aviso de cancelación', () => {
    expect(avisoCancelacion({ reembolso_sugerido_pct: 100, pagado_neto_q: 325 }, fmt)).toContain('100 %');
    expect(avisoCancelacion({ reembolso_sugerido_pct: null, pagado_neto_q: 325 }, fmt)).toContain('No se sugiere');
  });
  it('resume el historial: pares de/a, listas y valores sueltos', () => {
    expect(resumenCambios({ estado: { de: 'pagada', a: 'confirmada' }, personas: 2, campos_personales: ['email'], x: null, y: { z: 1 } }))
      .toBe('estado: pagada → confirmada · personas: 2 · campos personales: email');
  });
});

describe('estimaciones de reserva', () => {
  it('totalEstimado aplica acompañantes y descuento', () => {
    expect(totalEstimado({ personas: 2, acompanantes: 1, precioUnitarioQ: 100, precioAcompananteQ: 50, descuentoPct: 10 })).toBe(225);
    expect(totalEstimado({ personas: 3, acompanantes: 5, precioUnitarioQ: 100, precioAcompananteQ: null })).toBe(300);
  });
  it('maxPersonas usa el cupo libre o 30', () => {
    expect(maxPersonas(10, 4)).toBe(6);
    expect(maxPersonas(10, 10)).toBe(1);
    expect(maxPersonas(undefined, undefined)).toBe(30);
  });
  it('avisoExcedente dice cuánto sobra', () => {
    expect(avisoExcedente(500, 325, (n) => `Q${n}`)).toContain('Q175');
    expect(avisoExcedente(10, 325, (n) => `Q${n}`)).toContain('Q0');
  });
  it('cuerpoPago indica el campo con error', () => {
    const r = cuerpoPago({ metodo: '', moneda: 'GTQ', monto: '1', tipoCambio: '', referencia: '', recibidoEl: '2026-12-22' }, '2026-12-22');
    expect(r.ok === false && r.campo).toBe('metodo');
  });
});
