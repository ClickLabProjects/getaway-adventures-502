import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import { aProblema, type Problema } from './errores';

export interface Consulta<T> {
  data: T | null;
  cargando: boolean;
  error: Problema | null;
  recargar: () => void;
}

/** Ejecuta `fn` al montar y cuando cambian `deps`. `fn` debe lanzar (Problema o excepción) si falla. */
export function useConsulta<T>(fn: (signal: AbortSignal) => Promise<T>, deps: DependencyList): Consulta<T> {
  const [data, setData] = useState<T | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<Problema | null>(null);
  const [version, setVersion] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    const ctl = new AbortController();
    setCargando(true);
    setError(null);
    fnRef.current(ctl.signal).then(
      (d) => { if (!ctl.signal.aborted) { setData(d); setCargando(false); } },
      (e) => { if (!ctl.signal.aborted) { setError(aProblema(e)); setCargando(false); } },
    );
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  const recargar = useCallback(() => setVersion((v) => v + 1), []);
  return { data, cargando, error, recargar };
}

export interface Mutacion<A extends unknown[], R> {
  ejecutar: (...args: A) => Promise<R | undefined>;
  cargando: boolean;
  error: Problema | null;
}

/** Envuelve una acción de escritura. `ejecutar` devuelve undefined si falló (el error queda en `error`). */
export function useMutacion<A extends unknown[], R>(fn: (...args: A) => Promise<R>): Mutacion<A, R> {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<Problema | null>(null);
  const ejecutar = useCallback(async (...args: A) => {
    setCargando(true);
    setError(null);
    try {
      return await fn(...args);
    } catch (e) {
      setError(aProblema(e));
      return undefined;
    } finally {
      setCargando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fn]);
  return { ejecutar, cargando, error };
}
