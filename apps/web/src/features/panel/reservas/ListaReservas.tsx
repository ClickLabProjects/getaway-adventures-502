import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, Plus } from 'lucide-react';
import { api, descargarCsv } from '../../../lib/api/cliente';
import { useConsulta } from '../../../lib/api/hooks';
import { desenvolver } from '../../../lib/reserva/catalogo';
import { formatFecha, formatHora } from '../../../lib/formato';
import BadgeEstado from '../comunes/BadgeEstado';
import ConRol from '../comunes/ConRol';
import Dinero from '../comunes/Dinero';
import MensajeError from '../comunes/MensajeError';
import TablaCursor, { type Columna } from '../comunes/TablaCursor';
import { useFiltrosUrl } from '../comunes/useFiltrosUrl';
import { ES } from '../i18n';
import { estadoEfectivo, type ReservaLista } from './logica';
import NuevaReserva from './NuevaReserva';
import { ESTADO_PAGO, T, VISTAS } from './textos';
import './reservas.css';

const CLAVES = ['vista', 'estado', 'tour_id', 'desde', 'hasta', 'q'] as const;
type Estado = keyof typeof ES.estados;
type Vista = 'por_confirmar' | 'esperando_anticipo';

const columnas: Columna<ReservaLista>[] = [
  { titulo: 'Código', celda: (r) => <Link to={`/admin/reservas/${r.id}`} className="reserva-codigo">{r.codigo}</Link> },
  { titulo: 'Cliente', celda: (r) => <><strong>{r.nombre}</strong><br /><small className="muted">{r.telefono}</small></> },
  { titulo: 'Tour y salida', celda: (r) => <>{r.tour.nombre}<br /><small className="muted">{formatFecha(r.salida.fecha)} · {formatHora(r.salida.hora)}</small></> },
  { titulo: 'Personas', clase: 'num', celda: (r) => (r.acompanantes ? `${r.personas} + ${r.acompanantes}` : r.personas) },
  { titulo: 'Estado', celda: (r) => <BadgeEstado estado={estadoEfectivo(r.estado, r.expira_at)} /> },
  { titulo: 'Total', clase: 'num', celda: (r) => <Dinero monto={r.total_q} /> },
  { titulo: 'Saldo', clase: 'num', celda: (r) => <><Dinero monto={r.saldo_q} /><br /><small className="muted">{ESTADO_PAGO[r.estado_pago] ?? r.estado_pago}</small></> },
];

export default function ListaReservas() {
  const { filtros, setFiltros, limpiar } = useFiltrosUrl(CLAVES);
  const navegar = useNavigate();
  const tours = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/tours', { signal })), []);
  const [q, setQ] = useState(filtros.q);
  const [nueva, setNueva] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [errorCsv, setErrorCsv] = useState<unknown>(null);

  // El texto de búsqueda se aplica a la URL con una pausa para no consultar en cada tecla.
  useEffect(() => { setQ(filtros.q); }, [filtros.q]);
  useEffect(() => {
    if (q === filtros.q) return;
    const id = setTimeout(() => setFiltros({ q: q.trim() }), 400);
    return () => clearTimeout(id);
  }, [q, filtros.q, setFiltros]);

  const consulta = (cursor: string | null) => ({
    limite: 50,
    cursor: cursor ?? undefined,
    vista: (filtros.vista || undefined) as Vista | undefined,
    estado: (filtros.estado || undefined) as Estado | undefined,
    tour_id: filtros.tour_id || undefined,
    desde: filtros.desde || undefined,
    hasta: filtros.hasta || undefined,
    q: filtros.q || undefined,
  });

  const exportar = async () => {
    setExportando(true);
    setErrorCsv(null);
    try {
      const { limite: _l, cursor: _c, ...params } = consulta(null);
      await descargarCsv('/api/v1/panel/reservas/export.csv', params, 'reservas.csv');
    } catch (e) {
      setErrorCsv(e);
    } finally {
      setExportando(false);
    }
  };

  const hayFiltros = CLAVES.some((k) => filtros[k]);

  return (
    <div>
      <div className="admin-title">
        <div><h2>{T.tituloLista}</h2></div>
        <div className="row-actions">
          <ConRol minimo="admin">
            <button type="button" className="btn btn-ghost" onClick={() => void exportar()} disabled={exportando} aria-busy={exportando}>
              <Download size={16} aria-hidden="true" /> {T.exportar}
            </button>
          </ConRol>
          <button type="button" className="btn" onClick={() => setNueva(true)}><Plus size={16} aria-hidden="true" /> {T.nueva}</button>
        </div>
      </div>

      <div className="seg reservas-vistas" role="group" aria-label={T.vistas}>
        {VISTAS.map((v) => (
          <button key={v.valor} type="button" className={filtros.vista === v.valor ? 'active' : ''} aria-pressed={filtros.vista === v.valor}
            onClick={() => setFiltros({ vista: v.valor, estado: v.valor ? '' : filtros.estado })}>{v.etiqueta}</button>
        ))}
      </div>

      <form className="reservas-filtros" role="search" onSubmit={(e) => { e.preventDefault(); setFiltros({ q: q.trim() }); }}>
        <div>
          <label htmlFor="rf-q">{T.buscar}</label>
          <input id="rf-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} autoComplete="off" />
        </div>
        <div>
          <label htmlFor="rf-estado">{T.estado}</label>
          <select id="rf-estado" value={filtros.estado} onChange={(e) => setFiltros({ estado: e.target.value, vista: '' })}>
            <option value="">{T.todos}</option>
            {(Object.keys(ES.estados) as Estado[]).map((e) => <option key={e} value={e}>{ES.estados[e]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="rf-tour">{T.tour}</label>
          <select id="rf-tour" value={filtros.tour_id} onChange={(e) => setFiltros({ tour_id: e.target.value })}>
            <option value="">{T.todos}</option>
            {(tours.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="rf-desde">{T.desde}</label>
          <input id="rf-desde" type="date" value={filtros.desde} max={filtros.hasta || undefined} onChange={(e) => setFiltros({ desde: e.target.value })} />
        </div>
        <div>
          <label htmlFor="rf-hasta">{T.hasta}</label>
          <input id="rf-hasta" type="date" value={filtros.hasta} min={filtros.desde || undefined} onChange={(e) => setFiltros({ hasta: e.target.value })} />
        </div>
        {hayFiltros && <button type="button" className="btn btn-ghost" onClick={limpiar}>{T.limpiar}</button>}
      </form>
      {tours.error && <MensajeError error={tours.error} onReintentar={tours.recargar} />}
      {errorCsv ? <MensajeError error={errorCsv} /> : null}

      <TablaCursor<ReservaLista>
        etiqueta={T.tituloLista}
        columnas={columnas}
        clave={(r) => r.id}
        vacio={T.vacioLista}
        deps={[filtros.vista, filtros.estado, filtros.tour_id, filtros.desde, filtros.hasta, filtros.q]}
        cargarPagina={async (cursor, signal) => {
          const r = desenvolver(await api.GET('/api/v1/panel/reservas', { params: { query: consulta(cursor) }, signal }));
          return { items: r.items as unknown as ReservaLista[], siguiente: r.siguiente_cursor };
        }}
      />

      {nueva && <NuevaReserva onCerrar={() => setNueva(false)} onCreada={(id) => navegar(`/admin/reservas/${id}`)} />}
    </div>
  );
}
