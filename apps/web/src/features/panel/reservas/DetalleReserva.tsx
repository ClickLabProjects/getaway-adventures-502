import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Users } from 'lucide-react';
import { api } from '../../../lib/api/cliente';
import { useConsulta } from '../../../lib/api/hooks';
import { useRol } from '../../../lib/auth/SesionProvider';
import { formatFecha, formatHora, formatInstanteGT } from '../../../lib/formato';
import { desenvolver } from '../../../lib/reserva/catalogo';
import BadgeEstado from '../comunes/BadgeEstado';
import Dinero from '../comunes/Dinero';
import MensajeError from '../comunes/MensajeError';
import { ES } from '../i18n';
import {
  DialogoAnularPago, DialogoCambiarSalida, DialogoCancelarReserva, DialogoConfirmarReserva, DialogoCortesia, DialogoPago,
  DialogoPersonas, DialogoReactivarReserva, DialogoReembolso, type PropsDialogo,
} from './DialogosReserva';
import { accionesDisponibles, estadoEfectivo, pagoAnulable, resumenCambios, type HistorialItem, type PagoPanel, type ReservaDetalle } from './logica';
import { ESTADO_PAGO, ETIQUETA_ACCION, ETIQUETA_METODO, ETIQUETA_MOTIVO, ETIQUETA_ORIGEN, T, TIPO_PAGO } from './textos';
import './reservas.css';

type Dialogo = 'confirmar' | 'cancelar' | 'reactivar' | 'salida' | 'personas' | 'cortesia' | 'pago' | 'reembolso' | { anular: string };

const Fila = ({ k, children }: { k: string; children: ReactNode }) => <div><dt>{k}</dt><dd>{children}</dd></div>;

export default function DetalleReserva() {
  const { id = '' } = useParams();
  const rol = useRol();
  const consulta = useConsulta(async (signal) =>
    desenvolver(await api.GET('/api/v1/panel/reservas/{id}', { params: { path: { id } }, signal })) as unknown as ReservaDetalle, [id]);
  const tours = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/tours', { signal })), []);
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; tipo: 'ok' | 'aviso' } | null>(null);
  const r = consulta.data;

  if (consulta.error && !r) {
    const noExiste = consulta.error.code === 'GA_NO_ENCONTRADO';
    return (
      <div>
        <Link to="/admin/reservas" className="back">← {T.volver}</Link>
        {noExiste
          ? <p className="alert alert-error" role="alert">Esta reserva no existe.</p>
          : <MensajeError error={consulta.error} onReintentar={consulta.recargar} />}
      </div>
    );
  }
  if (!r) return <p className="muted" role="status">{ES.cargando}</p>;

  const estado = estadoEfectivo(r.estado, r.expira_at);
  const porConductor = tours.data?.find((t) => t.id === r.tour.id)?.unidad_cupo === 'vehiculos';
  const ac = accionesDisponibles({ ...r, estado }, rol);
  const cerrar = () => setDialogo(null);
  const propsDialogo: PropsDialogo = {
    reserva: r,
    onCerrar: cerrar,
    onHecho: (texto) => { cerrar(); setAviso(texto ? { texto, tipo: 'ok' } : null); consulta.recargar(); },
    onDesfase: () => { cerrar(); setAviso({ texto: 'La reserva cambió mientras trabajabas. Se recargó con los datos actuales; revisa y vuelve a intentar.', tipo: 'aviso' }); consulta.recargar(); },
  };

  return (
    <div>
      <Link to="/admin/reservas" className="back">← {T.volver}</Link>
      <div className="reserva-cabecera">
        <h2>{r.codigo}</h2>
        <BadgeEstado estado={estado} />
        {consulta.cargando && <span className="muted" role="status">{ES.cargando}</span>}
      </div>
      <p className="muted">{r.nombre} · {r.tour.nombre} · {formatFecha(r.salida.fecha)} {formatHora(r.salida.hora)}</p>

      <div aria-live="polite">
        {aviso && (
          <div className={`alert reserva-aviso ${aviso.tipo === 'ok' ? 'alert-ok' : 'alert-error'}`} role="status">
            <span>{aviso.texto}</span>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAviso(null)}>Cerrar aviso</button>
          </div>
        )}
      </div>
      {consulta.error && <MensajeError error={consulta.error} onReintentar={consulta.recargar} />}

      <div className="reserva-acciones" role="group" aria-label="Acciones de la reserva">
        {ac.confirmar && <button type="button" className="btn" onClick={() => setDialogo('confirmar')}>Confirmar</button>}
        {ac.pago && <button type="button" className="btn" onClick={() => setDialogo('pago')}>Registrar pago</button>}
        {ac.cambiarSalida && <button type="button" className="btn btn-ghost" onClick={() => setDialogo('salida')}>Cambiar salida</button>}
        {ac.personas && <button type="button" className="btn btn-ghost" onClick={() => setDialogo('personas')}>Cambiar personas</button>}
        {ac.reactivar && <button type="button" className="btn" onClick={() => setDialogo('reactivar')}>Reactivar</button>}
        {ac.reembolso && <button type="button" className="btn btn-ghost" onClick={() => setDialogo('reembolso')}>Reembolso</button>}
        {ac.cortesia && <button type="button" className="btn btn-ghost" onClick={() => setDialogo('cortesia')}>Cortesía</button>}
        {ac.cancelar && <button type="button" className="btn btn-ghost" onClick={() => setDialogo('cancelar')}>Cancelar reserva</button>}
        <Link to={`/admin/salidas/${r.salida.id}/viajeros`} className="btn btn-ghost"><Users size={16} aria-hidden="true" /> Viajeros de la salida</Link>
      </div>

      <div className="reserva-grid">
        <section className="panel" aria-labelledby="dr-cliente">
          <h3 id="dr-cliente">Cliente</h3>
          <dl className="facts">
            <Fila k="Nombre">{r.nombre}</Fila>
            <Fila k="Teléfono"><a href={`tel:${r.telefono}`}>{r.telefono}</a></Fila>
            <Fila k="Correo"><a href={`mailto:${r.email}`}>{r.email}</a></Fila>
            <Fila k="Idioma">{r.idioma === 'en' ? 'Inglés' : r.idioma === 'es' ? 'Español' : '—'}</Fila>
            <Fila k="Origen">{ETIQUETA_ORIGEN[r.origen] ?? r.origen}</Fila>
            <Fila k="Factura">{r.necesita_factura ? 'Sí' : 'No'}</Fila>
            {r.notas && <Fila k="Notas">{r.notas}</Fila>}
          </dl>
        </section>

        <section className="panel" aria-labelledby="dr-tour">
          <h3 id="dr-tour">Tour y salida</h3>
          <dl className="facts">
            <Fila k="Tour">{r.tour.nombre}</Fila>
            <Fila k="Salida">{formatFecha(r.salida.fecha, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {formatHora(r.salida.hora)}</Fila>
            <Fila k="Personas">{r.personas}</Fila>
            {r.precio_acompanante_q != null && <Fila k="Acompañantes">{r.acompanantes}</Fila>}
            <Fila k="Cambios de fecha">{r.cambios_fecha}</Fila>
            <Fila k="Creada">{formatInstanteGT(r.creado_en)}</Fila>
            {r.confirmada_en && <Fila k="Confirmada">{formatInstanteGT(r.confirmada_en)}</Fila>}
            {r.expira_at && estado !== 'confirmada' && estado !== 'pagada' && <Fila k="Expira">{formatInstanteGT(r.expira_at)}</Fila>}
            {r.cortesia && <Fila k="Cortesía">{r.cortesia.motivo} ({r.cortesia.por ?? '—'})</Fila>}
            {r.motivo_cancelacion && <Fila k="Motivo de cancelación">{ETIQUETA_MOTIVO[r.motivo_cancelacion] ?? r.motivo_cancelacion}</Fila>}
            {r.nota_cancelacion && <Fila k="Nota de cancelación">{r.nota_cancelacion}</Fila>}
          </dl>
        </section>

        <section className="panel" aria-labelledby="dr-dinero">
          <h3 id="dr-dinero">Totales y saldo</h3>
          <dl className="facts">
            <Fila k={porConductor ? 'Precio por conductor' : 'Precio por persona'}><Dinero monto={r.precio_unitario_q} /></Fila>
            {r.precio_acompanante_q != null && <Fila k="Precio por acompañante"><Dinero monto={r.precio_acompanante_q} /></Fila>}
            <Fila k="Subtotal"><Dinero monto={r.subtotal_q} /></Fila>
            {r.descuento_q > 0 && <Fila k={`Descuento (${r.descuento_pct} %)`}>− <Dinero monto={r.descuento_q} /></Fila>}
            <Fila k="Total"><strong><Dinero monto={r.total_q} /></strong></Fila>
            <Fila k={`Anticipo${r.pct_anticipo != null ? ` (${r.pct_anticipo} %)` : ''}`}>
              <Dinero monto={r.anticipo_q} />{r.anticipo_q ? (r.anticipo_cubierto ? ' · cubierto' : ' · pendiente') : ''}
            </Fila>
            <Fila k="Pagado neto"><Dinero monto={r.pagado_neto_q} /></Fila>
            {r.reembolsado_q > 0 && <Fila k="Reembolsado"><Dinero monto={r.reembolsado_q} /></Fila>}
            <Fila k="Saldo"><strong><Dinero monto={r.saldo_q} /></strong></Fila>
            <Fila k="Estado de pago">{ESTADO_PAGO[r.estado_pago] ?? r.estado_pago}</Fila>
            {r.excedente_q > 0 && <Fila k="Excedente"><Dinero monto={r.excedente_q} /></Fila>}
          </dl>
        </section>
      </div>

      <section className="reserva-seccion" aria-labelledby="dr-pagos">
        <h3 id="dr-pagos">Pagos</h3>
        {r.pagos.length === 0 ? <p className="muted">Todavía no hay pagos registrados.</p> : (
          <div className="panel-tabla-scroll">
            <table className="panel-tabla reserva-tabla-pagos">
              <caption className="sr-only">Pagos de la reserva</caption>
              <thead><tr><th scope="col">Fecha</th><th scope="col">Tipo</th><th scope="col">Método</th><th scope="col" className="num">Monto</th><th scope="col" className="num">En quetzales</th><th scope="col">Referencia</th><th scope="col">Registró</th><th scope="col"><span className="sr-only">Acciones</span></th></tr></thead>
              <tbody>
                {r.pagos.map((p) => <FilaPago key={p.id} p={p} todos={r.pagos} puedeAnular={ac.anularPago} onAnular={() => setDialogo({ anular: p.id })} />)}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="reserva-seccion" aria-labelledby="dr-hist">
        <h3 id="dr-hist">Historial</h3>
        {r.historial.length === 0 ? <p className="muted">Sin movimientos.</p> : (
          <ol className="historial">
            {[...r.historial].sort((a, b) => a.creado_en.localeCompare(b.creado_en)).map((h) => <ItemHistorial key={h.id} h={h} />)}
          </ol>
        )}
      </section>

      {dialogo === 'confirmar' && <DialogoConfirmarReserva {...propsDialogo} />}
      {dialogo === 'cancelar' && <DialogoCancelarReserva {...propsDialogo} />}
      {dialogo === 'reactivar' && <DialogoReactivarReserva {...propsDialogo} />}
      {dialogo === 'salida' && <DialogoCambiarSalida {...propsDialogo} />}
      {dialogo === 'personas' && <DialogoPersonas {...propsDialogo} />}
      {dialogo === 'cortesia' && <DialogoCortesia {...propsDialogo} />}
      {dialogo === 'pago' && <DialogoPago {...propsDialogo} />}
      {dialogo === 'reembolso' && <DialogoReembolso {...propsDialogo} />}
      {typeof dialogo === 'object' && dialogo !== null && <DialogoAnularPago {...propsDialogo} pagoId={dialogo.anular} />}
    </div>
  );
}

function FilaPago({ p, todos, puedeAnular, onAnular }: { p: PagoPanel; todos: PagoPanel[]; puedeAnular: boolean; onAnular: () => void }) {
  const anulado = p.tipo === 'pago' && !pagoAnulable(p, todos);
  const fechaPago = formatFecha(p.recibido_el, { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <tr className={anulado ? 'pago-anulado' : undefined}>
      <td data-label="Fecha">{fechaPago}</td>
      <td data-label="Tipo">{TIPO_PAGO[p.tipo] ?? p.tipo}{anulado ? ' (anulado)' : ''}</td>
      <td data-label="Método">{ETIQUETA_METODO[p.metodo] ?? p.metodo}</td>
      <td data-label="Monto" className="num">{p.moneda === 'USD' ? `US$ ${p.monto}${p.tipo_cambio ? ` × ${p.tipo_cambio}` : ''}` : <Dinero monto={p.monto} />}</td>
      <td data-label="En quetzales" className="num"><Dinero monto={p.monto_q} /></td>
      <td data-label="Referencia">{p.referencia ?? p.motivo ?? '—'}</td>
      <td data-label="Registró">{p.registrado_por}</td>
      <td>{puedeAnular && pagoAnulable(p, todos) && <button type="button" className="btn btn-sm btn-ghost" onClick={onAnular} aria-label={`Anular pago del ${fechaPago}, ${TIPO_PAGO[p.tipo] ?? p.tipo} de ${ETIQUETA_METODO[p.metodo] ?? p.metodo}`}>Anular</button>}</td>
    </tr>
  );
}

function ItemHistorial({ h }: { h: HistorialItem }) {
  const cambios = resumenCambios(h.cambios);
  return (
    <li>
      <strong>{ETIQUETA_ACCION[h.accion] ?? h.accion}</strong>
      <small>{formatInstanteGT(h.creado_en)} · {h.actor}</small>
      {h.motivo && <div>Motivo: {ETIQUETA_MOTIVO[h.motivo] ?? h.motivo}</div>}
      {cambios && <div className="cambios">{cambios}</div>}
    </li>
  );
}
