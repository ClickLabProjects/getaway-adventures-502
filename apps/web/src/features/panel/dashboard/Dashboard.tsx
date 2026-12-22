import { useState } from 'react';
import { api } from '../../../lib/api/cliente';
import { useConsulta } from '../../../lib/api/hooks';
import { desenvolver } from '../../../lib/reserva/catalogo';
import ConRol from '../comunes/ConRol';
import Dinero from '../comunes/Dinero';
import MensajeError from '../comunes/MensajeError';
import { tp } from '../i18n';
import BarChart from './charts/BarChart';
import { aPuntos, DIAS_OPCIONES, pct, PERIODOS, type Periodo } from './logica';
import { T } from './textos';
import './dashboard.css';

export default function Dashboard() {
  return (
    <section aria-labelledby="dash-h">
      <div className="admin-title"><div><h2 id="dash-h">{T.titulo}</h2><p className="muted">{T.subtitulo}</p></div></div>
      <Ocupacion />
      {/* Ni se monta para personal: así no se pide la ruta de ventas. */}
      <ConRol minimo="admin"><Ventas /></ConRol>
    </section>
  );
}

function Ocupacion() {
  const [dias, setDias] = useState<number>(14);
  const q = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/dashboard/ocupacion', { params: { query: { dias } }, signal })), [dias]);
  return (
    <div className="dash-bloque dash-ocup" aria-busy={q.cargando}>
      <h3>{T.ocupTitulo}</h3>
      <div className="dash-ctl">
        <label htmlFor="dash-dias">{T.ocupDias}</label>
        <select id="dash-dias" value={dias} onChange={(e) => setDias(Number(e.target.value))}>
          {DIAS_OPCIONES.map((n) => <option key={n} value={n}>{T.dias(n)}</option>)}
        </select>
      </div>
      {q.error && <MensajeError error={q.error} onReintentar={q.recargar} />}
      {q.cargando && !q.data && <p className="muted" role="status">{tp('cargando')}</p>}
      {q.data && <BarChart titulo={T.ocupGrafica} data={aPuntos(q.data)} formato={pct} orientacion="horizontal" vacio={T.ocupVacio} />}
    </div>
  );
}

function Ventas() {
  const [periodo, setPeriodo] = useState<Periodo>('30d');
  const q = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/dashboard/ventas', { params: { query: { periodo } }, signal })), [periodo]);
  const v = q.data;
  return (
    <div className="dash-bloque" aria-busy={q.cargando}>
      <h3>{T.ventasTitulo}</h3>
      <div className="dash-ctl">
        <label htmlFor="dash-periodo">{T.periodo}</label>
        <select id="dash-periodo" value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)}>
          {PERIODOS.map((p) => <option key={p} value={p}>{T.periodos[p]}</option>)}
        </select>
      </div>
      {q.error && <MensajeError error={q.error} onReintentar={q.recargar} />}
      {q.cargando && !v && <p className="muted" role="status">{tp('cargando')}</p>}
      {v && (
        <div className="stats dash-stats">
          <div className="stat"><span>{T.kpi.ventas}</span><strong><Dinero monto={v.ventas_q} /></strong><small>{T.reservasN(v.ventas_n)}</small></div>
          <div className="stat"><span>{T.kpi.cobrado}</span><strong><Dinero monto={v.cobrado_neto_q} /></strong><small>{T.notaCobrado}</small></div>
          <div className="stat"><span>{T.kpi.porCobrar}</span><strong><Dinero monto={v.por_cobrar_q} /></strong><small>{T.notaPorCobrar}</small></div>
          <div className="stat"><span>{T.kpi.anticipos}</span><strong><Dinero monto={v.anticipos_por_cobrar_q} /></strong><small>{T.notaAnticipos}</small></div>
          <div className="stat"><span>{T.kpi.cortesias}</span><strong>{v.cortesias_n}</strong></div>
          <div className="stat">
            <span>{T.kpi.cancelacion}</span>
            <strong>{v.tasa_cancelacion_pct === null ? T.sinDato : pct(v.tasa_cancelacion_pct)}</strong>
            <small>{T.notaCancelacion}</small>
          </div>
        </div>
      )}
    </div>
  );
}
