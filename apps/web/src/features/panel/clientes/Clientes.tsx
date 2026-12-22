import { useEffect, useState } from 'react';
import { api, descargarCsv } from '../../../lib/api/cliente';
import { useMutacion } from '../../../lib/api/hooks';
import { formatFecha } from '../../../lib/formato';
import { desenvolver } from '../../../lib/reserva/catalogo';
import ConRol from '../comunes/ConRol';
import Confirmar from '../comunes/Confirmar';
import Dinero from '../comunes/Dinero';
import MensajeError from '../comunes/MensajeError';
import TablaCursor, { type Columna } from '../comunes/TablaCursor';
import { useFiltrosUrl } from '../comunes/useFiltrosUrl';
import AnonimizarCliente from './AnonimizarCliente';
import { paramsLista, SEGMENTOS } from './logica';
import { T } from './textos';
import './clientes.css';
import type { components } from '@ga/contratos';

type Cliente = components['schemas']['ClienteDto'];
const CLAVES = ['segmento', 'acepta', 'q'] as const;
const dia = (f: string) => (f ? formatFecha(f, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export default function Clientes() {
  const { filtros, setFiltros, limpiar } = useFiltrosUrl(CLAVES);
  const [texto, setTexto] = useState(filtros.q);
  const [version, setVersion] = useState(0);
  const [consent, setConsent] = useState<Cliente | null>(null);
  const [anon, setAnon] = useState<Cliente | null>(null);
  const [aviso, setAviso] = useState('');

  // La búsqueda se aplica a la URL tras una pausa al escribir.
  useEffect(() => {
    if (texto === filtros.q) return;
    const id = setTimeout(() => setFiltros({ q: texto.trim() }), 400);
    return () => clearTimeout(id);
  }, [texto, filtros.q, setFiltros]);
  useEffect(() => { setTexto(filtros.q); }, [filtros.q]);

  const params = paramsLista(filtros);

  const cambiar = useMutacion(async (c: Cliente) => {
    desenvolver(await api.POST('/api/v1/panel/clientes/consentimiento', { body: { email: c.email, acepta: !c.acepta_promos } }));
    return true;
  });
  const exportar = useMutacion(async () => { await descargarCsv('/api/v1/panel/clientes/export.csv', {}, 'clientes.csv'); return true; });

  const confirmarConsent = async () => {
    if (consent && (await cambiar.ejecutar(consent))) { setConsent(null); setAviso(''); setVersion((v) => v + 1); }
  };

  const columnas: Columna<Cliente>[] = [
    { titulo: T.cols.cliente, celda: (c) => <>{c.nombre}<span className="cli-sub">{c.email}</span></> },
    { titulo: T.cols.contacto, celda: (c) => c.telefono || '—' },
    { titulo: T.cols.reservas, celda: (c) => <>{c.reservas}{c.reservas_activas > 0 && <span className="cli-sub">{T.activas(c.reservas_activas)}</span>}</> },
    { titulo: T.cols.pagado, celda: (c) => <Dinero monto={c.pagado_q} />, clase: 'num' },
    { titulo: T.cols.total, celda: (c) => <Dinero monto={c.total_q} />, clase: 'num' },
    { titulo: T.cols.ultima, celda: (c) => dia(c.ultima_reserva) },
    { titulo: T.cols.promos, celda: (c) => <span className={`badge ${c.acepta_promos ? 'badge-on' : 'badge-off'}`}>{c.acepta_promos ? T.si : T.no}</span> },
    {
      titulo: T.cols.acciones,
      celda: (c) => (
        <div className="cli-acciones">
          <button type="button" className="btn btn-sm btn-ghost" aria-label={`${c.acepta_promos ? T.darBaja : T.darAlta}: ${c.email}`} onClick={() => setConsent(c)}>{c.acepta_promos ? T.darBaja : T.darAlta}</button>
          <ConRol roles={['dueno']}>
            <button type="button" className="btn btn-sm btn-ghost" aria-label={`${T.anonimizar}: ${c.email}`} onClick={() => setAnon(c)}>{T.anonimizar}</button>
          </ConRol>
        </div>
      ),
    },
  ];

  return (
    <section aria-labelledby="cli-h">
      <div className="admin-title">
        <div><h2 id="cli-h">{T.titulo}</h2><p className="muted">{T.subtitulo}</p></div>
        <ConRol minimo="admin">
          <button type="button" className="btn btn-ghost" disabled={exportar.cargando} aria-busy={exportar.cargando} onClick={() => void exportar.ejecutar()}>
            {exportar.cargando ? T.exportando : T.exportar}
          </button>
        </ConRol>
      </div>
      {exportar.error && <MensajeError error={exportar.error} />}
      {aviso && <p className="alert cli-ok" role="status">{aviso}</p>}

      <div className="cli-filtros" role="search">
        <div>
          <label htmlFor="cli-q">{T.buscar}</label>
          <input id="cli-q" type="search" value={texto} maxLength={100} onChange={(e) => setTexto(e.target.value)} />
        </div>
        <div>
          <label htmlFor="cli-seg">{T.segmento}</label>
          <select id="cli-seg" value={filtros.segmento} onChange={(e) => setFiltros({ segmento: e.target.value })}>
            <option value="">{T.todos}</option>
            {SEGMENTOS.map((s) => <option key={s} value={s}>{T.segmentos[s]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="cli-ac">{T.consentimiento}</label>
          <select id="cli-ac" value={filtros.acepta} onChange={(e) => setFiltros({ acepta: e.target.value })}>
            <option value="">{T.todos}</option>
            <option value="true">{T.acepta.true}</option>
            <option value="false">{T.acepta.false}</option>
          </select>
        </div>
        <button type="button" className="btn btn-ghost" onClick={limpiar}>{T.limpiar}</button>
      </div>

      <TablaCursor<Cliente>
        etiqueta={T.titulo}
        vacio={T.vacio}
        columnas={columnas}
        clave={(c) => c.email}
        deps={[params.segmento, params.acepta, params.q, version]}
        cargarPagina={async (cursor, signal) => {
          const r = desenvolver(await api.GET('/api/v1/panel/clientes', { params: { query: { ...params, ...(cursor ? { cursor } : {}), limite: 50 } }, signal }));
          return { items: r.items, siguiente: r.siguiente_cursor };
        }}
      />

      {consent && (
        <Confirmar
          peligro={consent.acepta_promos}
          titulo={consent.acepta_promos ? T.tituloBaja : T.tituloAlta}
          cargando={cambiar.cargando}
          error={cambiar.error}
          onConfirmar={() => void confirmarConsent()}
          onCancelar={() => setConsent(null)}
        >
          <p>{consent.acepta_promos ? T.textoBaja(consent.email) : T.textoAlta(consent.email)}</p>
        </Confirmar>
      )}
      {anon && (
        <AnonimizarCliente
          correo={anon.email}
          onCerrar={() => setAnon(null)}
          onHecho={(n) => { setAnon(null); setAviso(T.anonOk(n)); setVersion((v) => v + 1); }}
        />
      )}
    </section>
  );
}
