import { describe, expect, it } from 'vitest';
import { formatearValor } from './logica';

describe('config/logica', () => {
  it('formatea valores', () => {
    expect(formatearValor({ valor: 48 })).toBe('48');
    expect(formatearValor({ horas: 48 })).toBe('48');
    expect(formatearValor(true)).toBe('Sí');
    expect(formatearValor(null)).toBe('—');
    expect(formatearValor({ a: 1, b: [2] })).toBe('{"a":1,"b":[2]}');
    expect(formatearValor('x')).toBe('x');
  });
});
