import { Link } from 'react-router-dom';
import { api } from '../../../lib/api/cliente';
import { useConsulta } from '../../../lib/api/hooks';
import { cssUrl } from '../../../lib/css';
import { asset } from '../../../lib/sitio';
import { desenvolver } from '../../../lib/reserva/catalogo';
import ConRol from '../comunes/ConRol';
import Dinero from '../comunes/Dinero';
import MensajeError from '../comunes/MensajeError';
import { ES, tp } from '../i18n';
import { TXT } from './textos';
import './tours.css';

export default function ListaTours() {
  const lista = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/tours', { signal })), []);

  return (
    <section aria-labelledby="tours-titulo">
      <div className="admin-title">
        <div>
          <h2 id="tours-titulo">{ES.secciones.tours}</h2>
          <p className="muted">{TXT.listaSub}</p>
        </div>
        <ConRol minimo="admin">
          <Link to="/admin/tours/nuevo" className="tours-link primario">{TXT.nuevo}</Link>
        </ConRol>
      </div>

      {lista.error ? <MensajeError error={lista.error} onReintentar={lista.recargar} />
        : lista.cargando && !lista.data ? <p role="status">{tp('cargando')}</p>
        : lista.data && lista.data.length === 0 ? <p className="empty card">{TXT.sinTours}</p>
        : (
          <ul className="tour-list" style={{ listStyle: 'none', padding: 0, margin: 0 }} aria-busy={lista.cargando}>
            {lista.data?.map((t) => (
              <li key={t.id} className={`tour-row${t.activo ? '' : ' is-off'}`}>
                <div className="tour-thumb" role="img" aria-label={t.nombre} style={t.imagen_url ? { backgroundImage: cssUrl(asset(t.imagen_url)) } : undefined} />
                <div className="tour-info">
                  <div className="tour-name">
                    <strong>{t.nombre}</strong>
                    <span className={`badge ${t.activo ? 'badge-on' : 'badge-off'}`}>{t.activo ? TXT.activo : TXT.inactivo}</span>
                  </div>
                  <div className="tours-meta">
                    <span>{TXT.precio}: <Dinero monto={t.precio_q} /></span>
                    <span>{TXT.cupoDefecto}: {t.cupo_defecto ?? '—'} {t.unidad_cupo === 'vehiculos' ? TXT.vehiculos : TXT.personas}</span>
                    <span>{t.destino}</span>
                  </div>
                </div>
                <div className="tour-actions">
                  <Link to={`/admin/tours/${t.id}`} className="tours-link" aria-label={`${TXT.editar}: ${t.nombre}`}>{TXT.editar}</Link>
                  <Link to={`/admin/tours/${t.id}/salidas`} className="tours-link" aria-label={`${TXT.salidas}: ${t.nombre}`}>{TXT.salidas}</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
