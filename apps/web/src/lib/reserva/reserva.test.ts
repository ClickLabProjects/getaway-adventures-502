import { describe, expect, it } from 'vitest';
import { agruparPorFecha, buscarSalida, salidaAutomatica, type SalidaPublica } from './salidas';
import { estimarTotal, limitarAcompanantes, requiereWhatsapp, topePersonas } from './personas';
import { claveParaEnvio, descartarClaveTras, huellaEnvio } from './idempotencia';

const s = (id: string, fecha: string, hora: string, disponibles = 10): SalidaPublica => ({ id, fecha, hora, cupo: 12, disponibles, precio_q: 100 });

describe('agruparPorFecha', () => {
  const dias = agruparPorFecha([s('c', '2030-06-16', '08:00'), s('b', '2030-06-15', '14:00'), s('a', '2030-06-15', '10:00', 0)]);
  it('ordena fechas y horarios', () => {
    expect(dias.map((d) => d.fecha)).toEqual(['2030-06-15', '2030-06-16']);
    expect(dias[0].salidas.map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('marca requiereHorario solo con más de una salida', () => {
    expect(dias[0].requiereHorario).toBe(true);
    expect(dias[1].requiereHorario).toBe(false);
  });
  it('suma cupo y detecta agotado', () => {
    expect(dias[0].disponibles).toBe(10);
    expect(agruparPorFecha([s('x', '2030-01-01', '08:00', 0)])[0].agotado).toBe(true);
  });
  it('salidaAutomatica solo si hay una salida con cupo', () => {
    expect(salidaAutomatica(dias[1])?.id).toBe('c');
    expect(salidaAutomatica(dias[0])).toBeUndefined();
    expect(salidaAutomatica(agruparPorFecha([s('x', '2030-01-01', '08:00', 0)])[0])).toBeUndefined();
  });
  it('buscarSalida', () => {
    expect(buscarSalida(dias, 'b')?.hora).toBe('14:00');
    expect(buscarSalida(dias, 'zz')).toBeUndefined();
  });
});

describe('tope de personas y WhatsApp', () => {
  it('usa el menor entre tope web, cupo y 30', () => {
    expect(topePersonas({ max_personas_web: 8 })).toBe(8);
    expect(topePersonas({ max_personas_web: 8, disponibles: 3 })).toBe(3);
    expect(topePersonas({ max_personas_web: 50, disponibles: 40 })).toBe(30);
    expect(topePersonas({ max_personas_web: 8, disponibles: 0 })).toBe(1);
  });
  it('requiereWhatsapp si supera el tope web', () => {
    expect(requiereWhatsapp(9, 8)).toBe(true);
    expect(requiereWhatsapp(8, 8)).toBe(false);
  });
});

describe('estimarTotal', () => {
  it('sin acompañantes', () => expect(estimarTotal({ precio_q: 250, personas: 3, acompanantes: 0, precio_acompanante_q: null })).toBe(750));
  it('con acompañantes', () => expect(estimarTotal({ precio_q: 400, personas: 2, acompanantes: 1, precio_acompanante_q: 150 })).toBe(950));
  it('ignora acompañantes si el tour no los admite', () => expect(estimarTotal({ precio_q: 400, personas: 2, acompanantes: 2, precio_acompanante_q: null })).toBe(800));
  it('limita acompañantes a 0..personas', () => {
    expect(limitarAcompanantes(5, 2)).toBe(2);
    expect(limitarAcompanantes(-1, 2)).toBe(0);
    expect(estimarTotal({ precio_q: 100, personas: 1, acompanantes: 9, precio_acompanante_q: 50 })).toBe(150);
  });
});

describe('Idempotency-Key', () => {
  let n = 0;
  const gen = () => `k${++n}`;
  const h1 = huellaEnvio({ a: 1, b: 'x' });
  it('huella no depende del orden de claves', () => expect(huellaEnvio({ b: 'x', a: 1 })).toBe(h1));
  it('primer envío genera clave', () => expect(claveParaEnvio(null, h1, gen).clave).toBe('k1'));
  it('reintento con mismos datos reutiliza', () => {
    const k = claveParaEnvio(null, h1, gen);
    expect(claveParaEnvio(k, h1, gen)).toBe(k);
  });
  it('datos distintos generan clave nueva', () => {
    const k = claveParaEnvio(null, h1, gen);
    expect(claveParaEnvio(k, huellaEnvio({ a: 2, b: 'x' }), gen).clave).not.toBe(k.clave);
  });
  it('se descarta tras éxito o conflicto, no tras error de red/5xx', () => {
    expect(descartarClaveTras({ ok: true })).toBe(true);
    expect(descartarClaveTras({ ok: false, code: 'GA_IDEMPOTENCIA_CONFLICTO' })).toBe(true);
    expect(descartarClaveTras({ ok: false, code: 'GA_SERVICIO_NO_DISPONIBLE' })).toBe(false);
    expect(descartarClaveTras({ ok: false, code: 'GA_ERROR_INTERNO' })).toBe(false);
  });
});
