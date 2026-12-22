import { describe, expect, it } from 'vitest';
import { camposConErrorApi, primerCampoConError, primerNombre, validarContacto } from './validacion';

describe('validarContacto', () => {
  it('acepta datos correctos', () => {
    expect(validarContacto({ nombre: 'Ana Pérez', email: 'a@b.co', telefono: '+502 5555 5555' })).toEqual({});
  });
  it('marca cada campo inválido', () => {
    const e = validarContacto({ nombre: ' A ', email: 'x@y', telefono: '123' });
    expect(e).toEqual({ nombre: 'tour.errName', email: 'tour.errEmail', telefono: 'tour.errPhone' });
    expect(primerCampoConError(e)).toBe('nombre');
    expect(primerCampoConError({ telefono: 'x' })).toBe('telefono');
  });
});

describe('camposConErrorApi', () => {
  it('lee objeto, lista de nombres y lista de objetos', () => {
    expect(camposConErrorApi({ email: ['mal'], notas: 'x' })).toEqual(['email']);
    expect(camposConErrorApi(['telefono', 'nombre'])).toEqual(['nombre', 'telefono']);
    expect(camposConErrorApi([{ path: ['email'] }, { campo: 'nombre.x' }])).toEqual(['nombre', 'email']);
    expect(camposConErrorApi(undefined)).toEqual([]);
  });
});

describe('primerNombre', () => {
  it('no falla con nombre vacío', () => {
    expect(primerNombre('')).toBe('');
    expect(primerNombre('  ')).toBe('');
    expect(primerNombre(' Ana  María ')).toBe('Ana');
  });
});
