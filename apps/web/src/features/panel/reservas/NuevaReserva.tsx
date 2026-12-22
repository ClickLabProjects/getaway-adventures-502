import { useMemo, useRef, useState, type FormEvent } from 'react';
import type { components } from '@ga/contratos';
import { api } from '../../../lib/api/cliente';
import { useConsulta, useMutacion } from '../../../lib/api/hooks';
import { desenvolver } from '../../../lib/reserva/catalogo';
import { formatFecha, formatHora } from '../../../lib/formato';
import Modal from '../comunes/Modal';
import MensajeError from '../comunes/MensajeError';
import { ES } from '../i18n';
import { crearGestorClave, hoyGT, maxPersonas, totalEstimado } from './logica';
import { formatQ } from '../../../lib/formato';
import { ORIGENES } from './textos';
import './reservas.css';

interface Props { onCerrar: () => void; onCreada: (id: string) => void }

type Origen = (typeof ORIGENES)[number]['valor'];

/** Alta de una reserva desde el panel: sin captcha ni tope web; nace confirmada salvo que se pida pendiente. */
export default function NuevaReserva({ onCerrar, onCreada }: Props) {
  const hoy = useMemo(() => hoyGT(), []);
  const tours = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/tours', { signal })), []);
  const [tourId, setTourId] = useState('');
  const [salidaId, setSalidaId] = useState('');
  const [personas, setPersonas] = useState('1');
  const [acompanantes, setAcompanantes] = useState('0');
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [telefono, setTelefono] = useState('');
  const [idioma, setIdioma] = useState<'es' | 'en'>('es');
  const [notas, setNotas] = useState('');
  const [factura, setFactura] = useState(false);
  const [origen, setOrigen] = useState<Origen | ''>('');
  const [estado, setEstado] = useState<'confirmada' | 'pendiente'>('confirmada');
  const [intento, setIntento] = useState(false);
  const clave = useRef(crearGestorClave()).current;

  const tour = tours.data?.find((t) => t.id === tourId);
  const salidas = useConsulta(async (signal) => {
    if (!tourId) return [];
    return desenvolver(await api.GET('/api/v1/panel/tours/{id}/salidas', { params: { path: { id: tourId }, query: { desde: hoy } }, signal }));
  }, [tourId, hoy]);

  const crear = useMutacion(async (body: components['schemas']['CrearPanelEntradaDto'], key: string) =>
    desenvolver(await api.POST('/api/v1/panel/reservas', { body, params: { header: { 'Idempotency-Key': key } } })));

  const conAcompanantes = tour?.precio_acompanante_q != null;
  const unidad = tour?.unidad_cupo === 'vehiculos' ? 'Vehículos' : 'Personas';
  const salida = salidas.data?.find((s) => s.id === salidaId);
  const max = maxPersonas(salida?.cupo, salida?.ocupados);
  const estimado = tour ? totalEstimado({
    personas: Number(personas) || 0, acompanantes: conAcompanantes ? Number(acompanantes) || 0 : 0,
    precioUnitarioQ: salida?.precio_q ?? tour.precio_q, precioAcompananteQ: tour.precio_acompanante_q ?? null,
  }) : null;
  const sucio = !!(tourId || nombre || email || telefono || notas || origen || factura);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setIntento(true);
    const form = e.currentTarget as HTMLFormElement;
    if (!form.checkValidity() || !salidaId || !origen) { form.reportValidity(); return; }
    const body = {
      salida_id: salidaId, nombre: nombre.trim(), email: email.trim(), telefono: telefono.trim(),
      personas: Number(personas), acompanantes: conAcompanantes ? Number(acompanantes) : 0,
      notas: notas.trim() || null, acepta_promos: false, necesita_factura: factura, idioma, origen, estado,
    };
    const r = await crear.ejecutar(body, clave(JSON.stringify(body)));
    if (r) onCreada(r.id);
  };

  return (
    <Modal titulo="Nueva reserva" onCerrar={onCerrar} sucio={sucio}>
      <form className="modal-form reservas-form" onSubmit={(e) => void enviar(e)} noValidate={false}>
        <label htmlFor="nr-tour">Tour *</label>
        <select id="nr-tour" value={tourId} required onChange={(e) => { setTourId(e.target.value); setSalidaId(''); }}>
          <option value="">Elige un tour</option>
          {(tours.data ?? []).filter((t) => t.activo).map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </select>
        {tours.error && <MensajeError error={tours.error} onReintentar={tours.recargar} />}

        <label htmlFor="nr-salida">Salida *</label>
        <select id="nr-salida" value={salidaId} required disabled={!tourId || salidas.cargando} aria-busy={salidas.cargando} onChange={(e) => setSalidaId(e.target.value)}>
          <option value="">{!tourId ? 'Primero elige un tour' : salidas.cargando ? ES.cargando : 'Elige una salida'}</option>
          {(salidas.data ?? []).map((s) => (
            <option key={s.id} value={s.id} disabled={!s.activo}>
              {formatFecha(s.fecha)} · {formatHora(s.hora)} · {Math.max(s.cupo - s.ocupados, 0)} libres{!s.activo ? ' (inactiva)' : ''}
            </option>
          ))}
        </select>
        {salidas.error && <MensajeError error={salidas.error} onReintentar={salidas.recargar} />}
        {tourId && !salidas.cargando && !salidas.error && salidas.data?.length === 0 && <p className="hint" role="status">Este tour no tiene salidas futuras.</p>}
        {salida && <p className="hint">Las salidas cerradas para la web también se pueden reservar desde el panel.</p>}

        <div className="campo-fila">
          <div>
            <label htmlFor="nr-personas">{unidad} *</label>
            <input id="nr-personas" type="number" inputMode="numeric" min={1} max={max} step={1} required value={personas} onChange={(e) => setPersonas(e.target.value)} />
          </div>
          {conAcompanantes && (
            <div>
              <label htmlFor="nr-acomp">Acompañantes</label>
              <input id="nr-acomp" type="number" inputMode="numeric" min={0} step={1} value={acompanantes} onChange={(e) => setAcompanantes(e.target.value)} />
            </div>
          )}
        </div>

        {estimado != null && tour && (
          <p role="status">Total estimado: <strong>{formatQ(estimado)}</strong>. El sistema calcula el total final (con descuentos y anticipo) al crear la reserva.</p>
        )}

        <label htmlFor="nr-nombre">Nombre del cliente *</label>
        <input id="nr-nombre" required maxLength={120} autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <label htmlFor="nr-email">Correo *</label>
        <input id="nr-email" type="email" required maxLength={254} autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        <div className="campo-fila">
          <div>
            <label htmlFor="nr-tel">Teléfono *</label>
            <input id="nr-tel" type="tel" required maxLength={20} autoComplete="off" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          </div>
          <div>
            <label htmlFor="nr-idioma">Idioma del cliente</label>
            <select id="nr-idioma" value={idioma} onChange={(e) => setIdioma(e.target.value as 'es' | 'en')}>
              <option value="es">Español</option>
              <option value="en">Inglés</option>
            </select>
          </div>
        </div>
        <label htmlFor="nr-notas">Notas</label>
        <textarea id="nr-notas" rows={2} maxLength={1000} value={notas} onChange={(e) => setNotas(e.target.value)} />
        <label className="check" htmlFor="nr-factura"><input id="nr-factura" type="checkbox" checked={factura} onChange={(e) => setFactura(e.target.checked)} /> Necesita factura</label>

        <div className="campo-fila">
          <div>
            <label htmlFor="nr-origen">Origen *</label>
            <select id="nr-origen" value={origen} required aria-invalid={intento && !origen} onChange={(e) => setOrigen(e.target.value as Origen)}>
              <option value="">Elige el origen</option>
              {ORIGENES.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="nr-estado">Estado inicial</label>
            <select id="nr-estado" value={estado} onChange={(e) => setEstado(e.target.value as 'confirmada' | 'pendiente')}>
              <option value="confirmada">Confirmada</option>
              <option value="pendiente">Pendiente</option>
            </select>
          </div>
        </div>
        {estado === 'pendiente' && <p className="hint">Una reserva pendiente no admite pagos hasta que se confirme.</p>}

        {crear.error ? <MensajeError error={crear.error} /> : null}
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={onCerrar}>{ES.cancelar}</button>
          <button type="submit" className="btn" disabled={crear.cargando} aria-busy={crear.cargando}>{crear.cargando ? 'Creando…' : 'Crear reserva'}</button>
        </div>
      </form>
    </Modal>
  );
}
