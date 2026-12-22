import { describe, expect, it } from 'vitest';
import {
  aFormulario, alternarDia, armarPatch, armarPatchSalida, diaIso, formularioACampos, hoyGT, listaHoras, sumarDias,
  validarArchivo, validarFormulario, validarGeneracion, type TourPanel,
} from './logica';

const tour: TourPanel = {
  id: 'a', slug: 'x', nombre: 'Tour', destino: 'Antigua', descripcion: 'd', imagen_url: null, precio_q: 150, duracion: '4 h',
  incluye: ['Guía', 'Agua'], punto_salida: 'Parque', activo: true, orden: 0, horario: null, galeria: [], lat: null, lng: null,
  nombre_en: null, destino_en: null, descripcion_en: null, duracion_en: null, punto_salida_en: null, horario_en: null, incluye_en: [],
  hora_salida: '07:00', horas_corte: null, max_personas_web: null, pct_anticipo: null, cierre_hora_dia_anterior: '18:00',
  precio_acompanante_q: null, unidad_cupo: 'personas', dias_semana: [1, 3], horas_salida: ['07:00'], cupo_defecto: 10,
  actualizado_en: '2026-01-01T00:00:00.123456Z',
};

describe('armarPatch', () => {
  it('sin cambios no envía nada', () => expect(armarPatch(tour, aFormulario(tour))).toEqual({}));
  it('solo los campos cambiados', () => {
    const f = { ...aFormulario(tour), precio_q: '175', nombre_en: ' Tour EN ', incluye: 'Guía\nAgua\nAlmuerzo' };
    expect(armarPatch(tour, f)).toEqual({ precio_q: 175, nombre_en: 'Tour EN', incluye: ['Guía', 'Agua', 'Almuerzo'] });
  });
  it('cambiar el modo de cierre limpia el otro campo', () => {
    const f = { ...aFormulario(tour), modoCierre: 'horas' as const, horas_corte: '12' };
    expect(armarPatch(tour, f)).toEqual({ cierre_hora_dia_anterior: null, horas_corte: 12 });
  });
  it('vaciar pct_anticipo = null (usa el global); acompañante se anula si no es vehículos', () => {
    const base: TourPanel = { ...tour, pct_anticipo: 30, unidad_cupo: 'vehiculos', precio_acompanante_q: 50 };
    const f = { ...aFormulario(base), pct_anticipo: '', unidad_cupo: 'personas' as const };
    expect(armarPatch(base, f)).toEqual({ pct_anticipo: null, unidad_cupo: 'personas', precio_acompanante_q: null });
  });
  it('listas: orden de días no cuenta; cambio sí', () => {
    const f = aFormulario(tour);
    expect(armarPatch(tour, { ...f, dias_semana: [3, 1] })).toEqual({});
    expect(armarPatch(tour, { ...f, dias_semana: [1, 3, 5] })).toEqual({ dias_semana: [1, 3, 5] });
    expect(armarPatch(tour, { ...f, horas_salida: '' })).toEqual({ horas_salida: null });
  });
  it('formularioACampos redondea tipos', () => expect(formularioACampos(aFormulario(tour)).precio_q).toBe(150));
});

describe('validarArchivo', () => {
  it('acepta jpeg/png/webp hasta 5 MB', () => {
    expect(validarArchivo({ type: 'image/png', size: 5 * 1024 * 1024 })).toBeNull();
    expect(validarArchivo({ type: 'image/webp', size: 10 })).toBeNull();
  });
  it('rechaza otros tipos, vacíos y grandes', () => {
    expect(validarArchivo({ type: 'image/gif', size: 10 })).toBe('tipo');
    expect(validarArchivo({ type: 'image/jpeg', size: 5 * 1024 * 1024 + 1 })).toBe('tamano');
    expect(validarArchivo({ type: 'image/jpeg', size: 0 })).toBe('vacio');
  });
});

describe('días ISO y fechas', () => {
  it('diaIso: lunes=1, domingo=7', () => {
    expect(diaIso('2026-12-21')).toBe(1); // lunes
    expect(diaIso('2026-12-27')).toBe(7);
    expect(diaIso('2026-12-26')).toBe(6);
  });
  it('alternarDia ordena', () => {
    expect(alternarDia([1, 5], 3)).toEqual([1, 3, 5]);
    expect(alternarDia([1, 3], 3)).toEqual([1]);
  });
  it('sumarDias y hoyGT', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(hoyGT(new Date('2026-12-22T03:00:00Z'))).toBe('2026-12-21');
  });
  it('listaHoras', () => expect(listaHoras('07:00, 13:00;  15:30')).toEqual(['07:00', '13:00', '15:30']));
});

describe('validarGeneracion', () => {
  const ok = { desde: '2026-12-22', hasta: '2027-01-22', dias: [1], horas: '07:00', cupo: '10' };
  const hoy = '2026-12-21';
  it('válido', () => expect(validarGeneracion(ok, hoy)).toBeNull());
  it('desde en el pasado', () => expect(validarGeneracion({ ...ok, desde: '2026-12-20' }, hoy)).toMatch(/anterior a hoy/));
  it('más de 366 días', () => expect(validarGeneracion({ ...ok, hasta: '2028-01-01' }, hoy)).toMatch(/366/));
  it('exactamente 366 pasa', () => expect(validarGeneracion({ ...ok, hasta: sumarDias(ok.desde, 366) }, hoy)).toBeNull());
  it('sin días / hora mala / cupo malo', () => {
    expect(validarGeneracion({ ...ok, dias: [] }, hoy)).toMatch(/día/);
    expect(validarGeneracion({ ...ok, horas: '7am' }, hoy)).toMatch(/HH:MM/);
    expect(validarGeneracion({ ...ok, cupo: '0' }, hoy)).toMatch(/cupo/);
  });
});

describe('armarPatchSalida', () => {
  const o = { cupo: 10, hora: '07:00', activo: true, precio_q: null };
  it('solo cambios', () => {
    expect(armarPatchSalida(o, { cupo: '12', hora: '07:00', activo: true, precio: '' }, true)).toEqual({ cupo: 12 });
    expect(armarPatchSalida(o, { cupo: '10', hora: '08:30', activo: false, precio: '99' }, true)).toEqual({ hora: '08:30', activo: false, precio_q: 99 });
  });
  it('personal no envía precio', () => {
    expect(armarPatchSalida(o, { cupo: '10', hora: '07:00', activo: true, precio: '99' }, false)).toEqual({});
  });
});

describe('validarFormulario (portada heredada)', () => {
  const legado: TourPanel = { ...tour, imagen_url: '/getaway-adventures-imagenes/a.jpg' };
  it('no exige https si la portada no cambió', () => expect(validarFormulario(aFormulario(legado), false, legado)).toBeNull());
  it('exige https si la portada cambió', () => {
    expect(validarFormulario({ ...aFormulario(legado), imagen_url: 'http://x.com/a.jpg' }, false, legado)).toMatch(/https/);
    expect(validarFormulario({ ...aFormulario(legado), imagen_url: 'https://x.com/a.jpg' }, false, legado)).toBeNull();
  });
});

describe('camposEnVacios', () => {
  it('lista los campos con ES y sin EN', async () => {
    const { camposEnVacios, formularioVacio } = await import('./logica');
    const f = { ...formularioVacio(), nombre: 'Volcán', nombre_en: 'Volcano', destino: 'Antigua', duracion: '4 h' };
    expect(camposEnVacios(f)).toEqual(['Destino', 'Duración']);
  });
});
