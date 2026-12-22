export const SEGMENTOS = ['recurrentes', 'nuevos', 'activos', 'inactivos'] as const;
export type Segmento = (typeof SEGMENTOS)[number];

export const esSegmento = (s: string): s is Segmento => (SEGMENTOS as readonly string[]).includes(s);

/** Parámetros de la lista a partir de los filtros de la URL; descarta valores que la API rechazaría. */
export function paramsLista(f: { segmento: string; acepta: string; q: string }) {
  const q = f.q.trim();
  return {
    segmento: esSegmento(f.segmento) ? f.segmento : undefined,
    acepta: f.acepta === 'true' || f.acepta === 'false' ? f.acepta : undefined,
    q: q ? q.slice(0, 100) : undefined,
  } as { segmento?: Segmento; acepta?: 'true' | 'false'; q?: string };
}

/** La confirmación de anonimizar exige escribir el correo exacto (sin importar mayúsculas ni espacios). */
export const coincideCorreo = (escrito: string, correo: string): boolean =>
  escrito.trim().toLowerCase() === correo.trim().toLowerCase() && correo.trim() !== '';
