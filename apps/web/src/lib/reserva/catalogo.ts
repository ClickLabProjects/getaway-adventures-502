import type { components } from '@ga/contratos';
import { aProblema, esProblema } from '../api/errores';
import type { Tour } from '../../types';

export type TourDto = components['schemas']['TourDto'];
export type PromocionDto = components['schemas']['PromocionDto'];
export type ReservaDto = components['schemas']['ReservaDto'];

/** Resultado de openapi-fetch → datos, o lanza Problema (error de la API o respuesta sin cuerpo). */
export function desenvolver<T>(r: { data?: T; error?: unknown; response: Response }): T {
  if (r.error !== undefined || r.data === undefined) throw esProblema(r.error) ? r.error : aProblema(r.response);
  return r.data;
}

/** TourDto de la API → Tour (forma que usan el mapa y las tarjetas). */
export function aTour(d: TourDto, orden: number): Tour {
  return { ...d, activo: true, orden } as Tour;
}
