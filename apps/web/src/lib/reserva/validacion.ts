// Validación del formulario de reservación (solo ayuda al turista; la API valida de verdad).
export type CampoContacto = 'nombre' | 'email' | 'telefono';
export type ClaveErrorCampo = 'tour.errName' | 'tour.errEmail' | 'tour.errPhone' | 'tour.errField';

const CAMPOS: readonly CampoContacto[] = ['nombre', 'email', 'telefono'];
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validarContacto(f: { nombre: string; email: string; telefono: string }): Partial<Record<CampoContacto, ClaveErrorCampo>> {
  const e: Partial<Record<CampoContacto, ClaveErrorCampo>> = {};
  const nombre = f.nombre.trim();
  if (nombre.length < 2 || nombre.length > 120) e.nombre = 'tour.errName';
  const email = f.email.trim();
  if (!RE_EMAIL.test(email) || email.length > 254) e.email = 'tour.errEmail';
  const tel = f.telefono.trim();
  if (tel.replace(/\D/g, '').length < 8 || tel.length > 20) e.telefono = 'tour.errPhone';
  return e;
}

/** Primer campo con error, en el orden en que aparecen en pantalla. */
export const primerCampoConError = (e: Partial<Record<CampoContacto, unknown>>): CampoContacto | undefined =>
  CAMPOS.find((c) => e[c]);

/**
 * Campos de contacto marcados por la API en la extensión `errors` de GA_VALIDACION.
 * Acepta un objeto { campo: mensaje }, una lista de nombres o una lista de { campo | field | path }.
 */
export function camposConErrorApi(errors: unknown): CampoContacto[] {
  const nombres: string[] = [];
  if (Array.isArray(errors)) {
    for (const x of errors) {
      if (typeof x === 'string') nombres.push(x);
      else if (x && typeof x === 'object') {
        const o = x as Record<string, unknown>;
        const v = o.campo ?? o.field ?? o.path;
        if (typeof v === 'string') nombres.push(v);
        else if (Array.isArray(v) && typeof v[0] === 'string') nombres.push(v[0]);
      }
    }
  } else if (errors && typeof errors === 'object') {
    nombres.push(...Object.keys(errors));
  }
  const vistos = new Set(nombres.map((n) => n.split('.')[0]));
  return CAMPOS.filter((c) => vistos.has(c));
}

/** Primer nombre, o '' si el nombre está vacío. */
export const primerNombre = (nombre: string): string => nombre.trim().split(/\s+/)[0] ?? '';
