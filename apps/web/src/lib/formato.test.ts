import { describe, expect, it } from 'vitest';
import { formatFecha, formatHora, formatInstanteGT, formatQ, whatsappLink } from './formato';

describe('formato', () => {
  it('dinero', () => {
    expect(formatQ(1250.5)).toMatch(/1,250\.50/);
    expect(formatQ(0)).toMatch(/0\.00/);
  });
  it('fecha GT sin corrimiento de día', () => {
    expect(formatFecha('2026-03-01', { day: 'numeric', month: 'long', year: 'numeric' }, 'es-GT')).toContain('1 de marzo');
    expect(formatFecha('2026-12-31', { day: 'numeric', month: 'short' }, 'en-US')).toBe('Dec 31');
  });
  it('hora', () => {
    expect(formatHora('07:00', 'es')).toBe('7:00 am');
    expect(formatHora('07:00', 'en')).toBe('7:00 AM');
    expect(formatHora('13:30:00', 'es')).toBe('1:30 pm');
    expect(formatHora('00:15', 'en')).toBe('12:15 AM');
    expect(formatHora('12:00', 'es')).toBe('12:00 pm');
  });
  it('instante UTC → Guatemala (UTC-6)', () => {
    const s = formatInstanteGT('2026-03-02T03:30:00Z', 'en');
    expect(s).toContain('Mar 1, 2026');
    expect(s).toMatch(/9:30\s?PM/i);
  });
  it('whatsapp', () => {
    expect(whatsappLink('hola mundo')).toBe('https://wa.me/50256333618?text=hola%20mundo');
  });
});
