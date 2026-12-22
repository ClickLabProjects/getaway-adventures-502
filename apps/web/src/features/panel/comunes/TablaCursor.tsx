import { useCallback, useEffect, useRef, useState, type DependencyList, type ReactNode } from 'react';
import { aProblema, type Problema } from '../../../lib/api/errores';
import { tp } from '../i18n';
import MensajeError from './MensajeError';

export interface Columna<T> { titulo: string; celda: (fila: T) => ReactNode; clase?: string }
export interface Pagina<T> { items: T[]; siguiente: string | null }

interface Props<T> {
  columnas: Columna<T>[];
  /** Pide una página; `cursor` null = primera. Debe lanzar si falla. */
  cargarPagina: (cursor: string | null, signal: AbortSignal) => Promise<Pagina<T>>;
  clave: (fila: T) => string;
  /** Al cambiar (filtros) se vuelve a la primera página. */
  deps?: DependencyList;
  vacio?: string;
  etiqueta: string;
}

/** Tabla con "cargar más" por cursor. Distingue error (con reintento) de vacío. */
export default function TablaCursor<T>({ columnas, cargarPagina, clave, deps = [], vacio, etiqueta }: Props<T>) {
  const [filas, setFilas] = useState<T[]>([]);
  const [siguiente, setSiguiente] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<Problema | null>(null);
  const ctl = useRef<AbortController | null>(null);
  const cuerpo = useRef<HTMLTableSectionElement>(null);
  const focoEn = useRef<number | null>(null);
  const filasRef = useRef<T[]>([]);
  filasRef.current = filas;
  const fnRef = useRef(cargarPagina);
  fnRef.current = cargarPagina;

  const pedir = useCallback(async (cursor: string | null) => {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setCargando(true);
    setError(null);
    focoEn.current = cursor ? filasRef.current.length : null;
    try {
      const p = await fnRef.current(cursor, c.signal);
      if (c.signal.aborted) return;
      setFilas((prev) => (cursor ? [...prev, ...p.items] : p.items));
      setSiguiente(p.siguiente);
    } catch (e) {
      if (!c.signal.aborted) setError(aProblema(e));
    } finally {
      if (!c.signal.aborted) setCargando(false);
    }
  }, []);

  useEffect(() => {
    setFilas([]);
    setSiguiente(null);
    void pedir(null);
    return () => ctl.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedir, ...deps]);

  // Tras "cargar más", el foco pasa a la primera fila nueva.
  useEffect(() => {
    if (focoEn.current == null || cargando) return;
    const fila = cuerpo.current?.rows[focoEn.current];
    focoEn.current = null;
    fila?.focus();
  }, [filas, cargando]);

  const estadoTexto = cargando ? tp('cargando')
    : !error && filas.length > 0 ? `${filas.length} ${filas.length === 1 ? 'resultado' : 'resultados'}${siguiente ? ' (hay más)' : ''}`
    : '';

  return (
    <div className="panel-tabla-caja" aria-busy={cargando}>
      {filas.length > 0 && (
        <div className="panel-tabla-scroll">
          <table className="panel-tabla">
            <caption className="sr-only">{etiqueta}</caption>
            <thead><tr>{columnas.map((c) => <th key={c.titulo} scope="col" className={c.clase}>{c.titulo}</th>)}</tr></thead>
            <tbody ref={cuerpo}>
              {filas.map((f) => <tr key={clave(f)} tabIndex={-1}>{columnas.map((c) => <td key={c.titulo} data-label={c.titulo} className={c.clase}>{c.celda(f)}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      )}
      <p className={cargando ? 'muted' : 'sr-only'} role="status">{estadoTexto}</p>
      {error && <MensajeError error={error} onReintentar={() => void pedir(siguiente && filas.length ? siguiente : null)} />}
      {!cargando && !error && filas.length === 0 && <p className="empty muted">{vacio ?? tp('sinResultados')}</p>}
      {!cargando && !error && siguiente && (
        <button type="button" className="btn btn-ghost panel-mas" onClick={() => void pedir(siguiente)}>{tp('cargarMas')}</button>
      )}
    </div>
  );
}
