import { describe, expect, it } from 'vitest';
import { CODIGOS_ERROR } from '@ga/contratos';
import { TEXTOS_ERROR } from '../i18n/errores';
import { aProblema, esProblema, mensajeError } from './errores';

describe('errores', () => {
  it('cada código tiene texto ES y EN', () => {
    for (const c of CODIGOS_ERROR) {
      expect(TEXTOS_ERROR[c].es.length, c).toBeGreaterThan(5);
      expect(TEXTOS_ERROR[c].en.length, c).toBeGreaterThan(5);
    }
    expect(Object.keys(TEXTOS_ERROR).sort()).toEqual([...CODIGOS_ERROR].sort());
  });
  it('interpola extras', () => {
    const p = { status: 409, code: 'GA_CUPO_INSUFICIENTE', disponibles: 3 };
    expect(mensajeError(p, 'es')).toContain('3 lugares');
    expect(mensajeError(p, 'en')).toContain('3 spots');
    expect(mensajeError({ status: 422, code: 'GA_LIMITE_PERSONAS', max_personas: 12 }, 'es')).toContain('12');
  });
  it('código desconocido cae al error interno', () => {
    expect(mensajeError({ status: 500, code: 'GA_NUEVO' }, 'en')).toBe(TEXTOS_ERROR.GA_ERROR_INTERNO.en);
  });
  it('aProblema normaliza', () => {
    expect(esProblema({ status: 404, code: 'GA_NO_ENCONTRADO' })).toBe(true);
    expect(aProblema(new TypeError('Failed to fetch')).code).toBe('GA_SERVICIO_NO_DISPONIBLE');
    expect(aProblema(new DOMException('t', 'TimeoutError')).code).toBe('GA_SERVICIO_NO_DISPONIBLE');
    expect(aProblema(new Response(null, { status: 503 })).code).toBe('GA_SERVICIO_NO_DISPONIBLE');
  });
});
