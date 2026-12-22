// Tope de personas, enlace a WhatsApp para grupos grandes y total ESTIMADO.
// El total real lo calcula la API; aquí solo se muestra una cifra orientativa.
export const MAX_ABSOLUTO_PERSONAS = 30;

export interface DatosTope {
  max_personas_web: number;
  /** Lugares libres de la salida elegida (undefined si aún no hay salida). */
  disponibles?: number;
}

/** Máximo de personas que el formulario permite: tope web del tour, cupo libre y tope absoluto del contrato. */
export function topePersonas({ max_personas_web, disponibles }: DatosTope): number {
  const tope = Math.min(Math.max(1, Math.floor(max_personas_web)), MAX_ABSOLUTO_PERSONAS);
  if (disponibles === undefined) return tope;
  return Math.max(1, Math.min(tope, Math.floor(disponibles)));
}

/** ¿Hay que mandar al turista a WhatsApp? Más personas que el tope web del tour (no por cupo agotado). */
export function requiereWhatsapp(personas: number, max_personas_web: number): boolean {
  return personas > max_personas_web;
}

/** Acompañantes válidos: 0..personas; entero. */
export function limitarAcompanantes(acompanantes: number, personas: number): number {
  if (!Number.isFinite(acompanantes)) return 0;
  return Math.min(Math.max(0, Math.floor(acompanantes)), Math.max(0, personas));
}

export interface DatosEstimado {
  precio_q: number;
  personas: number;
  acompanantes: number;
  /** null = el tour no admite acompañantes. */
  precio_acompanante_q: number | null;
}

/** Estimado = personas × precio + acompañantes × precio de acompañante. Sin descuento (lo aplica la API). */
export function estimarTotal(d: DatosEstimado): number {
  const acomp = d.precio_acompanante_q == null ? 0 : limitarAcompanantes(d.acompanantes, d.personas) * d.precio_acompanante_q;
  return Math.round((d.precio_q * d.personas + acomp) * 100) / 100;
}
