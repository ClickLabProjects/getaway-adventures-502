import type { CodigoError } from './codigos';
import { ErrorNegocio } from './error-negocio';

/** SQLSTATE propios (RAISE ... ERRCODE) -> código GA_*, status HTTP y mensaje seguro para el cliente. */
const TABLA: Record<string, { code: CodigoError; status: number; detail: string }> = {
  GA001: { code: 'GA_CUPO_INSUFICIENTE', status: 409, detail: 'No hay cupo suficiente en la salida.' }, // detalle con contexto abajo
  GA002: { code: 'GA_CUPO_MENOR_A_OCUPADO', status: 409, detail: 'El cupo no puede ser menor a los lugares ya ocupados.' },
  GA003: { code: 'GA_SALIDA_CERRADA', status: 409, detail: 'La salida seleccionada no está disponible.' },
  GA004: { code: 'GA_FUERA_DE_PLAZO', status: 409, detail: 'La reserva en línea para esta salida ya cerró.' },
  GA005: { code: 'GA_DESCUENTO_EXCEDE_TOPE', status: 422, detail: 'El descuento supera el máximo permitido para un código.' },
  GA006: { code: 'GA_TRANSICION_INVALIDA', status: 409, detail: 'Ese cambio de estado no está permitido.' },
  GA007: { code: 'GA_MOTIVO_REQUERIDO', status: 422, detail: 'Debes indicar un motivo.' },
  GA008: { code: 'GA_SALIDA_PASADA', status: 409, detail: 'La salida ya pasó.' },
  GA009: { code: 'GA_REEMBOLSO_EXCEDE', status: 422, detail: 'El reembolso supera lo pagado.' },
  GA010: { code: 'GA_PAGO_YA_ANULADO', status: 409, detail: 'El pago ya estaba anulado.' },
  GA011: { code: 'GA_EXCEDENTE_SIN_CONFIRMAR', status: 422, detail: 'Debes confirmar el excedente.' },
  GA012: { code: 'GA_CONFLICTO_VERSION', status: 409, detail: 'El registro cambió; recarga e intenta de nuevo.' },
  GA013: { code: 'GA_ULTIMO_DUENO', status: 409, detail: 'No se puede dejar al negocio sin un dueño activo.' },
  GA014: { code: 'GA_RESERVA_FUTURA_ACTIVA', status: 409, detail: 'Hay reservaciones futuras activas.' },
};

/** Convierte un error de Postgres con SQLSTATE de negocio en ErrorNegocio; null si no es uno conocido. */
export function traducirErrorSql(err: unknown): ErrorNegocio | null {
  if (err instanceof ErrorNegocio || typeof err !== 'object' || err === null) return null;
  const { code, detail } = err as { code?: unknown; detail?: unknown };
  if (typeof code !== 'string') return null;
  if (code === '23505') return new ErrorNegocio('GA_DUPLICADO', 409, 'Ya existe un registro con ese valor.');
  if (code === '23514') return new ErrorNegocio('GA_VALIDACION', 422, 'Los datos no cumplen las reglas de validación.');
  const e = TABLA[code];
  if (!e) return null;
  if (code === 'GA001') {
    let disponibles = 0;
    try {
      disponibles = Number((JSON.parse(typeof detail === 'string' ? detail : '{}') as { disponibles?: number }).disponibles ?? 0);
    } catch {
      /* detalle ilegible: se informa 0 */
    }
    return new ErrorNegocio(e.code, e.status, `Solo quedan ${disponibles} lugares disponibles.`, { disponibles });
  }
  return new ErrorNegocio(e.code, e.status, e.detail);
}
