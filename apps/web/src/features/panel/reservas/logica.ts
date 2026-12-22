import type { components } from '@ga/contratos';
import type { Rol } from '../../../lib/auth/roles';
import { rolTiene } from '../../../lib/auth/roles';

type S = components['schemas'];

export type EstadoReserva = 'pendiente' | 'confirmada' | 'pagada' | 'cancelada' | 'vencida';

export type SalidaRef = S['SalidaRefDto'];
export type TourRef = S['TourRefDto'];
export type Cortesia = S['CortesiaDto'];
export type PagoPanel = S['PagoPanelDto'];
export type HistorialItem = S['HistorialPanelDto'];
export type ReservaLista = S['ReservaListaDto'];
export type ReservaDetalle = S['ReservaDetalleDto'];
export interface Cancelacion extends ReservaDetalle { reembolso_sugerido_pct: 100 | null }
export interface CambioSalida extends ReservaDetalle { cambio_tardio: boolean; cambios_previos: number; precio_salida_destino_q?: number }
export type Viajero = S['ViajeroDto'];
export type ViajerosSalida = S['ViajerosSalidaDto'];

/** Una pendiente cuya expiración ya pasó se trata como vencida (la lista de la API ya lo hace; el detalle no siempre). */
export function estadoEfectivo(estado: string, expiraAt: string | null | undefined, ahora: number = Date.now()): EstadoReserva {
  if (estado === 'pendiente' && expiraAt && new Date(expiraAt).getTime() <= ahora) return 'vencida';
  return estado as EstadoReserva;
}

export interface AccionesReserva {
  confirmar: boolean; cancelar: boolean; reactivar: boolean; cambiarSalida: boolean; personas: boolean;
  cortesia: boolean; pago: boolean; reembolso: boolean; anularPago: boolean;
}

/** Qué botones mostrar. Solo es presentación: la API y la base validan de nuevo. */
export function accionesDisponibles(
  r: { estado: EstadoReserva; pagado_neto_q: number; cortesia: unknown; pagos: { tipo: string }[] },
  rol: Rol | null | undefined,
): AccionesReserva {
  const nada: AccionesReserva = { confirmar: false, cancelar: false, reactivar: false, cambiarSalida: false, personas: false, cortesia: false, pago: false, reembolso: false, anularPago: false };
  if (!rol || !rolTiene(rol, 'personal')) return nada;
  const e = r.estado;
  const activa = e === 'pendiente' || e === 'confirmada' || e === 'pagada';
  const esAdmin = rolTiene(rol, 'admin');
  const sinPagos = !r.pagos.some((p) => p.tipo === 'pago');
  return {
    confirmar: e === 'pendiente' || e === 'vencida',
    cancelar: e !== 'cancelada',
    reactivar: e === 'cancelada' || e === 'vencida',
    cambiarSalida: activa,
    personas: activa && !r.cortesia,
    cortesia: rol === 'dueno' && !r.cortesia && sinPagos && (e === 'pendiente' || e === 'vencida' || e === 'confirmada'),
    pago: e === 'confirmada' || e === 'pagada',
    reembolso: esAdmin && r.pagado_neto_q > 0,
    anularPago: esAdmin,
  };
}

/** Un pago se puede anular si es de tipo 'pago' y ninguna fila lo anula ya. */
export function pagoAnulable(pago: PagoPanel, pagos: PagoPanel[]): boolean {
  return pago.tipo === 'pago' && !pagos.some((p) => p.tipo === 'anulacion' && p.anula_pago_id === pago.id);
}

// ---------- Pagos ----------
export interface FormPago {
  metodo: string; moneda: string; monto: string; tipoCambio: string; referencia: string; recibidoEl: string;
}
export interface CuerpoPago {
  metodo: 'efectivo_q' | 'efectivo_usd' | 'transferencia' | 'deposito' | 'tarjeta_oficina' | 'enlace_pago';
  moneda: 'GTQ' | 'USD'; monto: number; tipo_cambio?: number; referencia?: string; recibido_el: string; confirmar_excedente?: true;
}

const aNumero = (txt: string): number => Number(txt.trim().replace(',', '.'));
const decimalesMax = (n: number, d: number) => Math.abs(Math.round(n * 10 ** d) / 10 ** d - n) < 1e-9;

/** Moneda que impone el método (efectivo_q = GTQ, efectivo_usd = USD); null = libre. */
export const monedaForzada = (metodo: string): 'GTQ' | 'USD' | null =>
  metodo === 'efectivo_usd' ? 'USD' : metodo === 'efectivo_q' ? 'GTQ' : null;

const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Arma el cuerpo de `POST /pagos`. En USD `monto` va en dólares y se manda el tipo de cambio; `monto_q` lo calcula la base. */
export type CampoPago = 'metodo' | 'moneda' | 'monto' | 'tipoCambio' | 'recibidoEl';

export function cuerpoPago(f: FormPago, hoy: string, confirmarExcedente = false): { ok: true; cuerpo: CuerpoPago } | { ok: false; error: string; campo: CampoPago } {
  const forzada = monedaForzada(f.metodo);
  if (!f.metodo) return { ok: false, error: 'Elige el método de pago.', campo: 'metodo' };
  const moneda = (forzada ?? f.moneda) as 'GTQ' | 'USD';
  if (moneda !== 'GTQ' && moneda !== 'USD') return { ok: false, error: 'Elige la moneda.', campo: 'moneda' };
  const monto = aNumero(f.monto);
  if (!f.monto.trim() || !Number.isFinite(monto) || monto <= 0) return { ok: false, error: 'El monto debe ser mayor que cero.', campo: 'monto' };
  if (!decimalesMax(monto, 2)) return { ok: false, error: 'El monto admite máximo 2 decimales.', campo: 'monto' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.recibidoEl)) return { ok: false, error: 'Indica la fecha de recepción.', campo: 'recibidoEl' };
  const dif = diasEntre(f.recibidoEl, hoy);
  if (dif < 0) return { ok: false, error: 'La fecha de recepción no puede ser futura.', campo: 'recibidoEl' };
  if (dif > 30) return { ok: false, error: 'La fecha de recepción no puede ser de hace más de 30 días.', campo: 'recibidoEl' };
  const cuerpo: CuerpoPago = { metodo: f.metodo as CuerpoPago['metodo'], moneda, monto, recibido_el: f.recibidoEl };
  if (moneda === 'USD') {
    const tc = aNumero(f.tipoCambio);
    if (!f.tipoCambio.trim() || !Number.isFinite(tc) || tc <= 0) return { ok: false, error: 'En USD indica el tipo de cambio.', campo: 'tipoCambio' };
    if (!decimalesMax(tc, 4)) return { ok: false, error: 'El tipo de cambio admite máximo 4 decimales.', campo: 'tipoCambio' };
    cuerpo.tipo_cambio = tc;
  }
  const ref = f.referencia.trim();
  if (ref) cuerpo.referencia = ref;
  if (confirmarExcedente) cuerpo.confirmar_excedente = true;
  return { ok: true, cuerpo };
}

/** Huella de lo que identifica un pago para la clave de idempotencia (sin `confirmar_excedente`, que es solo un permiso). */
export const huellaPago = (c: CuerpoPago): string =>
  JSON.stringify([c.metodo, c.moneda, c.monto, c.tipo_cambio ?? null, c.referencia ?? null, c.recibido_el]);

/**
 * Clave de idempotencia por intento lógico: se reutiliza en reintentos con los mismos datos
 * (incluida la confirmación de excedente) y cambia si el usuario edita el pago.
 */
export function crearGestorClave(generar: () => string = () => crypto.randomUUID()) {
  let clave: string | null = null;
  let huella: string | null = null;
  return (nueva: string): string => {
    if (clave === null || huella !== nueva) { clave = generar(); huella = nueva; }
    return clave;
  };
}

/** Fecha de hoy en Guatemala, 'YYYY-MM-DD'. */
export const hoyGT = (ahora: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guatemala', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);

/** Errores que indican que la pantalla quedó desfasada: hay que recargar y avisar. */
export const esDesfase = (code: string | undefined): boolean => code === 'GA_CONFLICTO_VERSION' || code === 'GA_TRANSICION_INVALIDA';

/** Texto del aviso tras cambiar de salida. */
export function avisoCambioSalida(r: Pick<CambioSalida, 'cambio_tardio' | 'cambios_previos' | 'precio_salida_destino_q' | 'precio_unitario_q'>, fmt: (n: number) => string): string {
  const partes = ['Salida cambiada.'];
  if (r.cambio_tardio) partes.push('Cambio tardío: faltan menos de 48 horas para la salida.');
  if (r.cambios_previos > 0) partes.push(`Esta reserva ya tenía ${r.cambios_previos} cambio${r.cambios_previos === 1 ? '' : 's'} de fecha antes de este.`);
  if (r.precio_salida_destino_q !== undefined) {
    partes.push(`La salida nueva tiene precio de ${fmt(r.precio_salida_destino_q)}, pero la reserva conserva su precio (${fmt(r.precio_unitario_q)}).`);
  }
  return partes.join(' ');
}

/** Texto del aviso tras cancelar. */
export function avisoCancelacion(r: Pick<Cancelacion, 'reembolso_sugerido_pct' | 'pagado_neto_q'>, fmt: (n: number) => string): string {
  const base = 'Reserva cancelada.';
  if (r.reembolso_sugerido_pct) return `${base} Reembolso sugerido: ${r.reembolso_sugerido_pct} % de lo pagado${r.pagado_neto_q > 0 ? ` (${fmt(r.pagado_neto_q)})` : ''}. Regístralo con "Reembolso" si corresponde.`;
  return `${base} No se sugiere reembolso por este motivo.`;
}

const valorCambio = (v: unknown): string => (v === null || v === undefined ? '—' : Array.isArray(v) ? v.join(', ') : String(v));

/** Resumen legible del `cambios` del historial: valores sueltos o pares { de, a }. No lleva datos personales (los excluye la base). */
export function resumenCambios(c: Record<string, unknown>): string {
  return Object.entries(c).flatMap(([k, v]): string[] => {
    const nombre = k.replace(/_/g, ' ');
    if (v && typeof v === 'object' && !Array.isArray(v) && 'de' in v && 'a' in v) {
      const { de, a } = v as { de: unknown; a: unknown };
      return [`${nombre}: ${valorCambio(de)} → ${valorCambio(a)}`];
    }
    if (Array.isArray(v) || ['string', 'number', 'boolean'].includes(typeof v)) return [`${nombre}: ${valorCambio(v)}`];
    return [];
  }).join(' · ');
}

/** Total estimado (solo orientativo: el cálculo real lo hace la base al guardar). */
export function totalEstimado(p: { personas: number; acompanantes: number; precioUnitarioQ: number; precioAcompananteQ: number | null; descuentoPct?: number }): number {
  const bruto = p.personas * p.precioUnitarioQ + (p.precioAcompananteQ == null ? 0 : p.acompanantes * p.precioAcompananteQ);
  return Math.round(bruto * (1 - (p.descuentoPct ?? 0) / 100) * 100) / 100;
}

/** Máximo de personas: el cupo libre de la salida o 30 si no se conoce. */
export const maxPersonas = (cupo: number | undefined, ocupados: number | undefined): number =>
  cupo == null || ocupados == null ? 30 : Math.max(cupo - ocupados, 1);

/** Texto del aviso de excedente sobre el saldo. */
export const avisoExcedente = (montoQ: number, saldoQ: number, fmt: (n: number) => string, aprox = false): string =>
  `Este pago supera el saldo por ${aprox ? 'aprox. ' : ''}${fmt(Math.max(Math.round((montoQ - saldoQ) * 100) / 100, 0))}. Si es correcto, confirma el excedente para registrarlo.`;
