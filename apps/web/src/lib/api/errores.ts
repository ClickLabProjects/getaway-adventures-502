import { CODIGOS_ERROR, type CodigoError } from '@ga/contratos';
import { TEXTOS_ERROR } from '../i18n/errores';

export type Idioma = 'en' | 'es';

/** Cuerpo `application/problem+json` de la API. */
export interface Problema {
  type?: string;
  title?: string;
  status: number;
  code: CodigoError | (string & {});
  detail?: string;
  [extra: string]: unknown;
}

const conocidos = new Set<string>(CODIGOS_ERROR);

export function esProblema(x: unknown): x is Problema {
  return typeof x === 'object' && x !== null
    && typeof (x as Problema).code === 'string' && typeof (x as Problema).status === 'number';
}

const sinConexion = (detail?: string): Problema => ({
  type: 'about:blank', title: 'Servicio no disponible', status: 0, code: 'GA_SERVICIO_NO_DISPONIBLE', detail,
});

/** Normaliza cualquier cosa (cuerpo de error, excepción de red/timeout, Response) a Problema. */
export function aProblema(e: unknown): Problema {
  if (esProblema(e)) return e;
  if (typeof Response !== 'undefined' && e instanceof Response) {
    return { type: 'about:blank', title: e.statusText || 'Error', status: e.status, code: codigoPorEstado(e.status) };
  }
  if (e instanceof Error || (typeof e === 'object' && e !== null && 'name' in e)) {
    // Red caída (TypeError de fetch), timeout (TimeoutError) o cancelación.
    return sinConexion((e as Error).message);
  }
  return sinConexion();
}

function codigoPorEstado(s: number): CodigoError {
  if (s === 401) return 'GA_NO_AUTENTICADO';
  if (s === 403) return 'GA_SIN_PERMISO';
  if (s === 404) return 'GA_NO_ENCONTRADO';
  if (s === 429) return 'GA_DEMASIADAS_SOLICITUDES';
  if (s === 502 || s === 503 || s === 504) return 'GA_SERVICIO_NO_DISPONIBLE';
  if (s >= 400 && s < 500) return 'GA_PETICION_INVALIDA';
  return 'GA_ERROR_INTERNO';
}

/** Mensaje para el usuario; interpola `{extra}` con los campos extra del problema. */
export function mensajeError(p: Problema, idioma: Idioma): string {
  const textos = conocidos.has(p.code) ? TEXTOS_ERROR[p.code as CodigoError] : TEXTOS_ERROR.GA_ERROR_INTERNO;
  return textos[idioma].replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = p[k];
    return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
  });
}
