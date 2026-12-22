import { api } from '../../../lib/api/cliente';
import { useConsulta } from '../../../lib/api/hooks';
import { formatInstanteGT } from '../../../lib/formato';
import { desenvolver } from '../../../lib/reserva/catalogo';
import MensajeError from '../comunes/MensajeError';
import { tp } from '../i18n';
import { formatearValor } from './logica';
import { T } from './textos';

export default function Configuracion() {
  const cfg = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/configuracion', { signal })), []);
  const his = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/configuracion/historial', { signal })), []);

  return (
    <section aria-labelledby="cfg-h">
      <div className="admin-title"><div><h2 id="cfg-h">{T.titulo}</h2><p className="muted">{T.subtitulo}</p></div></div>

      <h3>{T.valores}</h3>
      {cfg.error && <MensajeError error={cfg.error} onReintentar={cfg.recargar} />}
      {cfg.cargando && !cfg.data && <p className="muted" role="status">{tp('cargando')}</p>}
      {cfg.data && cfg.data.length === 0 && <p className="empty muted">{T.vacio}</p>}
      {cfg.data && cfg.data.length > 0 && (
        <div className="panel-tabla-scroll">
          <table className="panel-tabla">
            <caption className="sr-only">{T.valores}</caption>
            <thead><tr>{Object.values(T.cols).map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>
              {cfg.data.map((c) => (
                <tr key={c.clave}>
                  <td data-label={T.cols.clave}><code>{c.clave}</code></td>
                  <td data-label={T.cols.valor}>
                    <strong>{formatearValor(c.valor)}</strong>
                    {c.pendiente_confirmar && <> <span className="badge badge-warn" title={T.pendienteAyuda}>{T.pendiente}</span><small className="muted"> {T.pendienteAyuda}</small></>}
                  </td>
                  <td data-label={T.cols.descripcion}>{c.descripcion}</td>
                  <td data-label={T.cols.actualizado}>{formatInstanteGT(c.actualizado_en)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h3 style={{ marginTop: 28 }}>{T.historial}</h3>
      {his.error && <MensajeError error={his.error} onReintentar={his.recargar} />}
      {his.cargando && !his.data && <p className="muted" role="status">{tp('cargando')}</p>}
      {his.data && his.data.length === 0 && <p className="empty muted">{T.vacioHistorial}</p>}
      {his.data && his.data.length > 0 && (
        <div className="panel-tabla-scroll">
          <table className="panel-tabla">
            <caption className="sr-only">{T.historial}</caption>
            <thead><tr>{Object.values(T.colsH).map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>
              {his.data.map((h, i) => (
                <tr key={`${h.clave}-${h.cambiado_en}-${i}`}>
                  <td data-label={T.colsH.cuando}>{formatInstanteGT(h.cambiado_en)}</td>
                  <td data-label={T.colsH.clave}><code>{h.clave}</code></td>
                  <td data-label={T.colsH.antes}>{formatearValor(h.valor_anterior)}</td>
                  <td data-label={T.colsH.despues}>{formatearValor(h.valor_nuevo)}</td>
                  <td data-label={T.colsH.quien}>{h.cambiado_por ?? T.sistema}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
