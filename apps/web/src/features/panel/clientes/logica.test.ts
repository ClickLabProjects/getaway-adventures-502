import { describe, expect, it } from 'vitest';
import { coincideCorreo, paramsLista } from './logica';

describe('clientes/logica', () => {
  it('filtra parámetros inválidos', () => {
    expect(paramsLista({ segmento: 'x', acepta: 'si', q: '  ' })).toEqual({ segmento: undefined, acepta: undefined, q: undefined });
    expect(paramsLista({ segmento: 'nuevos', acepta: 'false', q: ' ana ' })).toEqual({ segmento: 'nuevos', acepta: 'false', q: 'ana' });
    expect(paramsLista({ segmento: '', acepta: '', q: 'a'.repeat(150) }).q).toHaveLength(100);
  });
  it('compara el correo', () => {
    expect(coincideCorreo(' ANA@x.com ', 'ana@x.com')).toBe(true);
    expect(coincideCorreo('ana@x.co', 'ana@x.com')).toBe(false);
    expect(coincideCorreo('', '')).toBe(false);
  });
});
