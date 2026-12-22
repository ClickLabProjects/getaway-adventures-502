import { describe, expect, it } from 'vitest';
import { aEntrada, FORM_VACIO, normalizarCodigo, validar, vigencia } from './logica';

describe('promociones/logica', () => {
  it('normaliza el código', () => expect(normalizarCodigo(' ver ano 1')).toBe('VERANO1'));

  it('valida forma', () => {
    expect(validar({ ...FORM_VACIO, titulo: 'Verano' })).toEqual({});
    expect(Object.keys(validar(FORM_VACIO))).toEqual(['titulo']);
    const e = validar({ ...FORM_VACIO, titulo: 'ok', codigo: 'a!', descuento_pct: '101', aplica_todos: false, desde: '2026-02-02', hasta: '2026-02-01', imagen_url: 'http://x.com/a.png' });
    expect(Object.keys(e).sort()).toEqual(['codigo', 'descuento_pct', 'hasta', 'imagen_url', 'tour_id']);
    expect(validar({ ...FORM_VACIO, titulo: 'ok', descuento_pct: '' }).descuento_pct).toBe(true);
  });

  it('arma la entrada con nulos y sin tour si aplica a todos', () => {
    const e = aEntrada({ ...FORM_VACIO, titulo: ' Verano ', codigo: 'ver 10', tour_id: 'x', descuento_pct: '12.5' });
    expect(e).toMatchObject({ titulo: 'Verano', codigo: 'VER10', descuento_pct: 12.5, tour_id: null, titulo_en: null, desde: null, aplica_todos: true });
    expect(aEntrada({ ...FORM_VACIO, titulo: 'a1', aplica_todos: false, tour_id: 't1' }).tour_id).toBe('t1');
  });

  it('etiqueta la vigencia', () => {
    const hoy = '2026-06-10';
    expect(vigencia({ activo: false, desde: null, hasta: null }, hoy)).toBe('inactiva');
    expect(vigencia({ activo: true, desde: '2026-06-11', hasta: null }, hoy)).toBe('programada');
    expect(vigencia({ activo: true, desde: null, hasta: '2026-06-09' }, hoy)).toBe('vencida');
    expect(vigencia({ activo: true, desde: '2026-06-10', hasta: '2026-06-10' }, hoy)).toBe('activa');
  });
});
