import { Link, useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { api } from '../../../lib/api/cliente';
import { useConsulta } from '../../../lib/api/hooks';
import { formatFecha, formatHora } from '../../../lib/formato';
import { desenvolver } from '../../../lib/reserva/catalogo';
import BadgeEstado from '../comunes/BadgeEstado';
import Dinero from '../comunes/Dinero';
import MensajeError from '../comunes/MensajeError';
import { ES } from '../i18n';
import type { ViajerosSalida as Datos } from './logica';
import { ESTADO_PAGO } from './textos';
import './reservas.css';

export default function ViajerosSalida() {
  const { id = '' } = useParams();
  const c = useConsulta(async (signal) =>
    desenvolver(await api.GET('/api/v1/panel/salidas/{id}/viajeros', { params: { path: { id } }, signal })) as unknown as Datos, [id]);
  const d = c.data;

  if (c.error && !d) {
    return (
      <div>
        <Link to="/admin/reservas" className="back no-imprimir">← Volver a reservas</Link>
        {c.error.code === 'GA_NO_ENCONTRADO' ? <p className="alert alert-error" role="alert">Esta salida no existe.</p> : <MensajeError error={c.error} onReintentar={c.recargar} />}
      </div>
    );
  }
  if (!d) return <p className="muted" role="status">{ES.cargando}</p>;

  const unidad = d.tour.unidad_cupo === 'vehiculos' ? 'vehículos' : 'personas';
  return (
    <div>
      <Link to={`/admin/tours/${d.tour.id}/salidas`} className="back no-imprimir">← Salidas del tour</Link>
      <div className="admin-title">
        <div>
          <h2>Viajeros: {d.tour.nombre}</h2>
          <p className="muted">{formatFecha(d.salida.fecha, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {formatHora(d.salida.hora)}{!d.salida.activo ? ' · salida cerrada' : ''}</p>
        </div>
        <button type="button" className="btn btn-ghost no-imprimir" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> Imprimir</button>
      </div>

      {c.error && <MensajeError error={c.error} onReintentar={c.recargar} />}

      <div className="ocupacion">
        <p><strong>{d.ocupados} de {d.salida.cupo}</strong> {unidad} ocupados · {d.disponibles} disponibles</p>
        <progress max={d.salida.cupo} value={Math.min(d.ocupados, d.salida.cupo)} aria-label={`Ocupación: ${d.ocupados} de ${d.salida.cupo} ${unidad}`} />
      </div>

      {d.viajeros.length === 0 ? <p className="empty muted">Esta salida no tiene reservas activas.</p> : (
        <div className="panel-tabla-scroll">
          <table className="panel-tabla viajeros-tabla">
            <caption className="sr-only">Viajeros de la salida</caption>
            <thead><tr><th scope="col">Código</th><th scope="col">Nombre</th><th scope="col">Teléfono</th><th scope="col" className="num">{d.tour.unidad_cupo === 'vehiculos' ? 'Vehículos' : 'Personas'}</th><th scope="col">Estado</th><th scope="col" className="num">Saldo</th><th scope="col">Notas</th></tr></thead>
            <tbody>
              {d.viajeros.map((v) => (
                <tr key={v.reserva_id}>
                  <td data-label="Código"><Link to={`/admin/reservas/${v.reserva_id}`} className="reserva-codigo">{v.codigo}</Link></td>
                  <td data-label="Nombre">{v.nombre}</td>
                  <td data-label="Teléfono">{v.telefono}</td>
                  <td data-label="Cantidad" className="num">{v.acompanantes ? `${v.personas} + ${v.acompanantes}` : v.personas}</td>
                  <td data-label="Estado"><BadgeEstado estado={v.estado as keyof typeof ES.estados} /></td>
                  <td data-label="Saldo" className="num"><Dinero monto={v.saldo_q} /><br /><small className="muted">{ESTADO_PAGO[v.estado_pago] ?? v.estado_pago}</small></td>
                  <td data-label="Notas">{v.notas ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
