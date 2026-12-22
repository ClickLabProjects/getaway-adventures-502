/** Texto legible de un valor JSON de configuración: si es `{ valor: x }` muestra x; si no, JSON compacto. */
export function formatearValor(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'object' && !Array.isArray(v)) {
    const claves = Object.keys(v as object);
    if (claves.length === 1) return formatearValor((v as Record<string, unknown>)[claves[0]]);
  }
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (typeof v === 'number') return String(v);
  return JSON.stringify(v);
}
