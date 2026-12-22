import { useMemo, useState } from 'react';
import { api } from '../../../lib/api/cliente';
import { useConsulta, useMutacion } from '../../../lib/api/hooks';
import { formatFecha } from '../../../lib/formato';
import { desenvolver } from '../../../lib/reserva/catalogo';
import ConRol from '../comunes/ConRol';
import Confirmar from '../comunes/Confirmar';
import MensajeError from '../comunes/MensajeError';
import { tp } from '../i18n';
import FormularioPromo from './FormularioPromo';
import { hoyGT, vigencia, type EstadoVigencia, type PromoPanel } from './logica';
import { T } from './textos';
import './promociones.css';

const CLASE: Record<EstadoVigencia, string> = { activa: 'badge-on', programada: 'badge-info', vencida: 'badge-warn', inactiva: 'badge-off' };
const fecha = (f: string | null) => (f ? formatFecha(f, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export default function Promociones() {
  const lista = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/promociones', { signal })), []);
  const tours = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/tours', { signal })), []);
  const [edicion, setEdicion] = useState<PromoPanel | 'nueva' | null>(null);
  const [alternar, setAlternar] = useState<PromoPanel | null>(null);
  const hoy = hoyGT();

  const nombreTour = useMemo(() => new Map((tours.data ?? []).map((t) => [t.id, t.nombre])), [tours.data]);
  const opciones = useMemo(() => (tours.data ?? []).map((t) => ({ id: t.id, nombre: t.nombre })), [tours.data]);

  const cambiarActivo = useMutacion(async (p: PromoPanel) => {
    desenvolver(await api.PATCH('/api/v1/panel/promociones/{id}', { params: { path: { id: p.id } }, body: { activo: !p.activo } }));
    return true;
  });

  const confirmarAlternar = async () => {
    if (!alternar) return;
    if (await cambiarActivo.ejecutar(alternar)) { setAlternar(null); lista.recargar(); }
  };

  return (
    <section aria-labelledby="promo-h">
      <div className="admin-title">
        <div><h2 id="promo-h">{T.titulo}</h2><p className="muted">{T.subtitulo}</p></div>
        <ConRol minimo="admin" fallback={<p className="muted">{T.soloLectura}</p>}>
          <button type="button" className="btn" onClick={() => setEdicion('nueva')}>{T.nueva}</button>
        </ConRol>
      </div>

      {lista.error && <MensajeError error={lista.error} onReintentar={lista.recargar} />}
      {lista.cargando && !lista.data && <p className="muted" role="status">{tp('cargando')}</p>}
      {lista.data && lista.data.length === 0 && <p className="empty muted">{T.vacio}</p>}
      {lista.data && lista.data.length > 0 && (
        <div className="panel-tabla-scroll" aria-busy={lista.cargando}>
          <table className="panel-tabla">
            <caption className="sr-only">{T.titulo}</caption>
            <thead>
              <tr>
                <th scope="col">{T.cols.titulo}</th><th scope="col">{T.cols.codigo}</th><th scope="col">{T.cols.descuento}</th>
                <th scope="col">{T.cols.alcance}</th><th scope="col">{T.cols.vigencia}</th><th scope="col">{T.cols.estado}</th>
                <ConRol minimo="admin"><th scope="col">{T.cols.acciones}</th></ConRol>
              </tr>
            </thead>
            <tbody>
              {lista.data.map((p) => {
                const v = vigencia(p, hoy);
                return (
                  <tr key={p.id}>
                    <td data-label={T.cols.titulo}>{p.titulo}</td>
                    <td data-label={T.cols.codigo}>{p.codigo ? <code>{p.codigo}</code> : <span className="muted">—</span>}</td>
                    <td data-label={T.cols.descuento}>{p.descuento_pct}%</td>
                    <td data-label={T.cols.alcance}>{p.aplica_todos ? T.todos : (p.tour_id && nombreTour.get(p.tour_id)) || T.tourDesconocido}</td>
                    <td data-label={T.cols.vigencia}>{p.desde || p.hasta ? T.desdeHasta(fecha(p.desde), fecha(p.hasta)) : <span className="muted">{T.sinFechas}</span>}</td>
                    <td data-label={T.cols.estado}><span className={`badge ${CLASE[v]}`}>{T.estado[v]}</span></td>
                    <ConRol minimo="admin">
                      <td data-label={T.cols.acciones}>
                        <div className="promo-acciones">
                          <button type="button" className="btn btn-sm btn-ghost" aria-label={`${T.editar}: ${p.titulo}`} onClick={() => setEdicion(p)}>{T.editar}</button>
                          <button type="button" className="btn btn-sm btn-ghost" aria-label={`${p.activo ? T.desactivar : T.activar}: ${p.titulo}`} onClick={() => setAlternar(p)}>{p.activo ? T.desactivar : T.activar}</button>
                        </div>
                      </td>
                    </ConRol>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="fine">{T.nota}</p>

      {edicion && (
        <FormularioPromo
          promo={edicion === 'nueva' ? null : edicion}
          tours={opciones}
          toursError={!!tours.error}
          onCerrar={() => setEdicion(null)}
          onGuardada={() => { setEdicion(null); lista.recargar(); }}
        />
      )}
      {alternar && (
        <Confirmar
          titulo={T.confirmarActivo(!alternar.activo, alternar.titulo)}
          textoConfirmar={alternar.activo ? T.desactivar : T.activar}
          peligro={alternar.activo}
          cargando={cambiarActivo.cargando}
          error={cambiarActivo.error}
          onConfirmar={() => void confirmarAlternar()}
          onCancelar={() => setAlternar(null)}
        />
      )}
    </section>
  );
}
