import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Filtros del listado en la URL (?estado=…&q=…). Cambiar un filtro descarta el cursor. */
export function useFiltrosUrl<K extends string>(claves: readonly K[]) {
  const [params, setParams] = useSearchParams();
  const clavesTxt = claves.join(',');

  const filtros = useMemo(() => {
    const r = {} as Record<K, string>;
    for (const k of claves) r[k] = params.get(k) ?? '';
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, clavesTxt]);

  const setFiltros = useCallback((parcial: Partial<Record<K, string>>) => {
    setParams((prev) => {
      const sig = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(parcial) as [K, string | undefined][]) {
        if (v === undefined || v === '') sig.delete(k); else sig.set(k, v);
      }
      sig.delete('cursor');
      return sig;
    }, { replace: true });
  }, [setParams]);

  const limpiar = useCallback(() => {
    setParams((prev) => {
      const sig = new URLSearchParams(prev);
      for (const k of claves) sig.delete(k);
      sig.delete('cursor');
      return sig;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setParams, clavesTxt]);

  return { filtros, setFiltros, limpiar };
}
