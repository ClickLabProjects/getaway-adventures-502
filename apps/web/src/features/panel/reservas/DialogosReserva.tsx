import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../../../lib/api/cliente';
import { useConsulta, useMutacion } from '../../../lib/api/hooks';
import { formatFecha, formatHora, formatQ } from '../../../lib/formato';
import { desenvolver } from '../../../lib/reserva/catalogo';
import Confirmar from '../comunes/Confirmar';
import DialogoMotivo from '../comunes/DialogoMotivo';
import MensajeError from '../comunes/MensajeError';
import Modal from '../comunes/Modal';
import { ES } from '../i18n';
import {
  avisoCambioSalida, avisoCancelacion, avisoExcedente, crearGestorClave, cuerpoPago, esDesfase, hoyGT, huellaPago, maxPersonas, monedaForzada, totalEstimado,
  type CampoPago,
  type Cancelacion, type CambioSalida, type FormPago, type ReservaDetalle,
} from './logica';
import { ETIQUETA_METODO, METODOS_PAGO, METODOS_REEMBOLSO, MOTIVOS_CANCELACION } from './textos';
import './reservas.css';

export interface PropsDialogo {
  reserva: ReservaDetalle;
  onCerrar: () => void;
  /** La acción se aplicó: cierra el diálogo, recarga el detalle y muestra `aviso`. */
  onHecho: (aviso?: string) => void;
  /** La reserva cambió por otro lado (versión o transición): recarga y avisa. */
  onDesfase: () => void;
}

/** Mutación que además avisa si la pantalla quedó desfasada. */
function useAccion<A extends unknown[], R>(fn: (...a: A) => Promise<R>, onDesfase: () => void) {
  const m = useMutacion(fn);
  const ref = useRef(onDesfase);
  ref.current = onDesfase;
  useEffect(() => { if (m.error && esDesfase(m.error.code)) ref.current(); }, [m.error]);
  return m;
}

const idReserva = (r: ReservaDetalle) => ({ path: { id: r.id } });

function Botones({ cargando, texto, onCerrar, peligro }: { cargando: boolean; texto: string; onCerrar: () => void; peligro?: boolean }) {
  return (
    <div className="row-actions">
      <button type="button" className="btn btn-ghost" onClick={onCerrar}>{ES.cancelar}</button>
      <button type="submit" className={peligro ? 'btn btn-peligro' : 'btn'} disabled={cargando} aria-busy={cargando}>{texto}</button>
    </div>
  );
}

// ---------- Confirmar ----------
export function DialogoConfirmarReserva({ reserva, onCerrar, onHecho, onDesfase }: PropsDialogo) {
  const a = useAccion(async () => desenvolver(await api.POST('/api/v1/panel/reservas/{id}/confirmar', { params: idReserva(reserva) })), onDesfase);
  return (
    <Confirmar titulo="Confirmar reserva" textoConfirmar="Confirmar reserva" cargando={a.cargando} error={a.error && !esDesfase(a.error.code) ? a.error : null}
      onCancelar={onCerrar} onConfirmar={() => void a.ejecutar().then((r) => { if (r) onHecho('Reserva confirmada.'); })}>
      <p>¿Confirmar la reserva {reserva.codigo} de {reserva.nombre}? Se revisará que haya cupo en la salida.</p>
    </Confirmar>
  );
}

// ---------- Cancelar ----------
export function DialogoCancelarReserva({ reserva, onCerrar, onHecho, onDesfase }: PropsDialogo) {
  const a = useAccion(async (motivo: string, nota?: string) => desenvolver(await api.POST('/api/v1/panel/reservas/{id}/cancelar', {
    params: idReserva(reserva), body: { motivo: motivo as (typeof MOTIVOS_CANCELACION)[number]['valor'], nota: nota ?? null },
  })) as unknown as Cancelacion, onDesfase);
  return (
    <DialogoMotivo titulo={`Cancelar reserva ${reserva.codigo}`} motivos={MOTIVOS_CANCELACION.map((m) => ({ valor: m.valor, etiqueta: m.etiqueta }))}
      notaObligatoriaPara={['otro']} textoConfirmar="Cancelar reserva" peligro cargando={a.cargando} error={a.error && !esDesfase(a.error.code) ? a.error : null}
      resumen={(
        <>
          <dl className="resumen-dialogo">
            <div><dt>Cliente</dt><dd>{reserva.nombre}</dd></div>
            <div><dt>Salida</dt><dd>{formatFecha(reserva.salida.fecha)} · {formatHora(reserva.salida.hora)}</dd></div>
            <div><dt>Total</dt><dd>{formatQ(reserva.total_q)}</dd></div>
            <div><dt>Pagado neto</dt><dd>{formatQ(reserva.pagado_neto_q)}</dd></div>
          </dl>
          <p>Se libera el cupo de la salida.</p>
        </>
      )}
      onCancelar={onCerrar} onConfirmar={({ motivo, nota }) => void a.ejecutar(motivo, nota).then((r) => { if (r) onHecho(avisoCancelacion(r, formatQ)); })} />
  );
}

// ---------- Reactivar ----------
export function DialogoReactivarReserva({ reserva, onCerrar, onHecho, onDesfase }: PropsDialogo) {
  const [estado, setEstado] = useState<'confirmada' | 'pendiente'>('confirmada');
  const a = useAccion(async (e: 'confirmada' | 'pendiente') => desenvolver(await api.POST('/api/v1/panel/reservas/{id}/reactivar', { params: idReserva(reserva), body: { estado: e } })), onDesfase);
  return (
    <Modal titulo={`Reactivar reserva ${reserva.codigo}`} onCerrar={onCerrar}>
      <form className="modal-form" onSubmit={(e) => { e.preventDefault(); void a.ejecutar(estado).then((r) => { if (r) onHecho('Reserva reactivada.'); }); }}>
        <p>Solo se reactiva si la salida tiene cupo.</p>
        <label htmlFor="rea-estado">Reactivar como</label>
        <select id="rea-estado" value={estado} onChange={(e) => setEstado(e.target.value as 'confirmada' | 'pendiente')}>
          <option value="confirmada">Confirmada</option>
          <option value="pendiente">Pendiente</option>
        </select>
        {a.error && !esDesfase(a.error.code) ? <MensajeError error={a.error} /> : null}
        <Botones cargando={a.cargando} texto="Reactivar" onCerrar={onCerrar} />
      </form>
    </Modal>
  );
}

// ---------- Cambiar salida ----------
export function DialogoCambiarSalida({ reserva, onCerrar, onHecho, onDesfase }: PropsDialogo) {
  const hoy = useMemo(() => hoyGT(), []);
  const [destino, setDestino] = useState('');
  const salidas = useConsulta(async (signal) =>
    desenvolver(await api.GET('/api/v1/panel/tours/{id}/salidas', { params: { path: { id: reserva.tour.id }, query: { desde: hoy } }, signal })), [reserva.tour.id, hoy]);
  const a = useAccion(async (id: string) => desenvolver(await api.POST('/api/v1/panel/reservas/{id}/cambiar-salida', { params: idReserva(reserva), body: { salida_id: id } })) as unknown as CambioSalida, onDesfase);
  const opciones = (salidas.data ?? []).filter((s) => s.id !== reserva.salida.id && s.activo);
  const enviar = (e: FormEvent) => { e.preventDefault(); if (destino) void a.ejecutar(destino).then((r) => { if (r) onHecho(avisoCambioSalida(r, formatQ)); }); };
  return (
    <Modal titulo={`Cambiar salida de ${reserva.codigo}`} onCerrar={onCerrar}>
      <form className="modal-form" onSubmit={enviar}>
        <p>Actual: {formatFecha(reserva.salida.fecha)} · {formatHora(reserva.salida.hora)}. La reserva conserva su precio y descuento.</p>
        <label htmlFor="cs-destino">Nueva salida (mismo tour) *</label>
        <select id="cs-destino" required value={destino} aria-busy={salidas.cargando} disabled={salidas.cargando} onChange={(e) => setDestino(e.target.value)}>
          <option value="">{salidas.cargando ? ES.cargando : 'Elige una salida'}</option>
          {opciones.map((s) => <option key={s.id} value={s.id}>{formatFecha(s.fecha)} · {formatHora(s.hora)} · {Math.max(s.cupo - s.ocupados, 0)} libres</option>)}
        </select>
        {salidas.error && <MensajeError error={salidas.error} onReintentar={salidas.recargar} />}
        {!salidas.cargando && !salidas.error && opciones.length === 0 && <p className="hint" role="status">No hay otras salidas futuras activas para este tour.</p>}
        {a.error && !esDesfase(a.error.code) ? <MensajeError error={a.error} /> : null}
        <Botones cargando={a.cargando || !destino} texto="Cambiar salida" onCerrar={onCerrar} />
      </form>
    </Modal>
  );
}

// ---------- Personas ----------
export function DialogoPersonas({ reserva, onCerrar, onHecho, onDesfase }: PropsDialogo) {
  const [personas, setPersonas] = useState(String(reserva.personas));
  const [acomp, setAcomp] = useState(String(reserva.acompanantes));
  const conAcomp = reserva.precio_acompanante_q != null;
  const salidas = useConsulta(async (signal) =>
    desenvolver(await api.GET('/api/v1/panel/tours/{id}/salidas', { params: { path: { id: reserva.tour.id }, query: { desde: reserva.salida.fecha } }, signal })), [reserva.tour.id, reserva.salida.fecha]);
  const salida = salidas.data?.find((s) => s.id === reserva.salida.id);
  // Las plazas de esta misma reserva ya cuentan como ocupadas.
  const max = maxPersonas(salida?.cupo, salida ? salida.ocupados - reserva.personas : undefined);
  const nuevo = totalEstimado({
    personas: Number(personas) || 0, acompanantes: conAcomp ? Number(acomp) || 0 : 0,
    precioUnitarioQ: reserva.precio_unitario_q, precioAcompananteQ: reserva.precio_acompanante_q, descuentoPct: reserva.descuento_pct,
  });
  const a = useAccion(async (p: number, ac: number | undefined) => desenvolver(await api.POST('/api/v1/panel/reservas/{id}/personas', { params: idReserva(reserva), body: { personas: p, acompanantes: ac } })), onDesfase);
  return (
    <Modal titulo={`Cambiar personas de ${reserva.codigo}`} onCerrar={onCerrar} sucio={personas !== String(reserva.personas) || acomp !== String(reserva.acompanantes)}>
      <form className="modal-form" onSubmit={(e) => { e.preventDefault(); void a.ejecutar(Number(personas), conAcomp ? Number(acomp) : undefined).then((r) => { if (r) onHecho('Personas actualizadas; el total y el anticipo se recalcularon.'); }); }}>
        <p>El total se recalcula con el precio y el descuento guardados en la reserva.</p>
        <div className="campo-fila">
          <div>
            <label htmlFor="cp-personas">Personas *</label>
            <input id="cp-personas" type="number" inputMode="numeric" min={1} max={max} step={1} required aria-describedby="cp-estimado" value={personas} onChange={(e) => setPersonas(e.target.value)} />
          </div>
          {conAcomp && (
            <div>
              <label htmlFor="cp-acomp">Acompañantes</label>
              <input id="cp-acomp" type="number" inputMode="numeric" min={0} step={1} aria-describedby="cp-estimado" value={acomp} onChange={(e) => setAcomp(e.target.value)} />
            </div>
          )}
        </div>
        <p id="cp-estimado" role="status">Total estimado nuevo: <strong>{formatQ(nuevo)}</strong> (ahora {formatQ(reserva.total_q)}). El sistema hace el cálculo final al guardar.</p>
        {reserva.pagos.length > 0 && <p className="alert alert-error" role="note">Esta reserva ya tiene pagos registrados (pagado neto {formatQ(reserva.pagado_neto_q)}). Revisa el saldo después de guardar.</p>}
        {salidas.error && <MensajeError error={salidas.error} onReintentar={salidas.recargar} />}
        {a.error && !esDesfase(a.error.code) ? <MensajeError error={a.error} /> : null}
        <Botones cargando={a.cargando} texto="Guardar" onCerrar={onCerrar} />
      </form>
    </Modal>
  );
}

// ---------- Texto libre con motivo (cortesía, anular pago) ----------
function DialogoTexto({ titulo, intro, etiqueta, textoConfirmar, peligro, cargando, error, onConfirmar, onCancelar, children }: {
  titulo: string; intro: ReactNode; etiqueta: string; textoConfirmar: string; peligro?: boolean; cargando: boolean; error: unknown;
  onConfirmar: (texto: string) => void; onCancelar: () => void; children?: ReactNode;
}) {
  const [texto, setTexto] = useState('');
  const [intento, setIntento] = useState(false);
  const falta = intento && !texto.trim();
  return (
    <Modal titulo={titulo} onCerrar={onCancelar} sucio={!!texto}>
      <form className="modal-form" noValidate onSubmit={(e) => { e.preventDefault(); setIntento(true); if (texto.trim()) onConfirmar(texto.trim()); }}>
        {intro}
        {children}
        <label htmlFor="dt-texto">{etiqueta} *</label>
        <textarea id="dt-texto" rows={3} maxLength={500} value={texto} aria-invalid={falta} aria-describedby={falta ? 'dt-err' : undefined} onChange={(e) => setTexto(e.target.value)} />
        {falta && <p id="dt-err" className="alert alert-error" role="alert">Este campo es obligatorio.</p>}
        {error ? <MensajeError error={error} /> : null}
        <Botones cargando={cargando} texto={textoConfirmar} onCerrar={onCancelar} peligro={peligro} />
      </form>
    </Modal>
  );
}

export function DialogoCortesia({ reserva, onCerrar, onHecho, onDesfase }: PropsDialogo) {
  const a = useAccion(async (motivo: string) => desenvolver(await api.POST('/api/v1/panel/reservas/{id}/cortesia', { params: idReserva(reserva), body: { motivo, confirmar: true } })), onDesfase);
  return (
    <DialogoTexto titulo={`Cortesía para ${reserva.codigo}`} etiqueta="Motivo de la cortesía" textoConfirmar="Dar cortesía" peligro cargando={a.cargando}
      error={a.error && !esDesfase(a.error.code) ? a.error : null} onCancelar={onCerrar}
      intro={<p className="alert alert-error" role="note">Se perdonan {formatQ(reserva.total_q)}. La reserva quedará en Q0 y como pagada. No se puede deshacer desde esta pantalla.</p>}
      onConfirmar={(m) => void a.ejecutar(m).then((r) => { if (r) onHecho('Cortesía aplicada.'); })} />
  );
}

export function DialogoAnularPago({ reserva, pagoId, onCerrar, onHecho, onDesfase }: PropsDialogo & { pagoId: string }) {
  const pago = reserva.pagos.find((p) => p.id === pagoId);
  const a = useAccion(async (motivo: string) => desenvolver(await api.POST('/api/v1/panel/pagos/{id}/anular', { params: { path: { id: pagoId } }, body: { motivo } })), onDesfase);
  return (
    <DialogoTexto titulo={`Anular pago de ${reserva.codigo}`} etiqueta="Motivo de la anulación" textoConfirmar="Anular pago" peligro cargando={a.cargando}
      error={a.error && !esDesfase(a.error.code) ? a.error : null} onCancelar={onCerrar}
      intro={<>
        {pago && <p><strong>{formatQ(pago.monto_q)} · {ETIQUETA_METODO[pago.metodo] ?? pago.metodo} · {formatFecha(pago.recibido_el, { day: 'numeric', month: 'short', year: 'numeric' })}</strong></p>}
        <p>Se registra una anulación nueva; el pago original no se modifica.</p>
      </>}
      onConfirmar={(m) => void a.ejecutar(m).then((r) => { if (r) onHecho('Pago anulado.'); })} />
  );
}

// ---------- Registrar pago ----------
export function DialogoPago({ reserva, onCerrar, onHecho, onDesfase }: PropsDialogo) {
  const hoy = useMemo(() => hoyGT(), []);
  const [f, setF] = useState<FormPago>({ metodo: '', moneda: 'GTQ', monto: '', tipoCambio: '', referencia: '', recibidoEl: hoy });
  const [errorForm, setErrorForm] = useState<{ error: string; campo: CampoPago } | null>(null);
  const [pideExcedente, setPideExcedente] = useState(false);
  const clave = useRef(crearGestorClave()).current;
  const a = useAccion(async (cuerpo: NonNullable<ReturnType<typeof armar>>, key: string) => desenvolver(await api.POST('/api/v1/panel/reservas/{id}/pagos', {
    params: { path: { id: reserva.id }, header: { 'Idempotency-Key': key } }, body: cuerpo,
  })), onDesfase);
  const forzada = monedaForzada(f.metodo);
  const moneda = forzada ?? f.moneda;
  const set = (p: Partial<FormPago>) => { setF((x) => ({ ...x, ...p })); setPideExcedente(false); setErrorForm(null); };

  function armar(confirmar: boolean) {
    const r = cuerpoPago(f, hoy, confirmar);
    if (!r.ok) { setErrorForm({ error: r.error, campo: r.campo }); return null; }
    return r.cuerpo;
  }

  const enviar = async (confirmar: boolean) => {
    const cuerpo = armar(confirmar);
    if (!cuerpo) return;
    // Misma clave mientras no cambien los datos del pago (reintentos y confirmación de excedente).
    const r = await a.ejecutar(cuerpo, clave(huellaPago(cuerpo)));
    if (r) onHecho(r.saldo.excedente_q > 0 ? `Pago registrado. Hay un excedente de ${formatQ(r.saldo.excedente_q)} sobre el total.` : 'Pago registrado.');
  };

  useEffect(() => { if (a.error?.code === 'GA_EXCEDENTE_SIN_CONFIRMAR') setPideExcedente(true); }, [a.error]);
  const montoNum = Number(f.monto.trim().replace(',', '.'));
  const montoQ = moneda === 'USD' ? montoNum * Number(f.tipoCambio.trim().replace(',', '.')) : montoNum;
  const inv = (c: CampoPago) => (errorForm?.campo === c ? true : undefined);
  const desc = (c: CampoPago) => (errorForm?.campo === c ? 'pg-error' : undefined);
  const errorMostrar = a.error && !esDesfase(a.error.code) && a.error.code !== 'GA_EXCEDENTE_SIN_CONFIRMAR' ? a.error : null;

  return (
    <Modal titulo={`Registrar pago de ${reserva.codigo}`} onCerrar={onCerrar} sucio={!!(f.metodo || f.monto || f.referencia || f.tipoCambio)}>
      <form className="modal-form" noValidate onSubmit={(e) => { e.preventDefault(); void enviar(pideExcedente); }}>
        <p>Saldo pendiente: <strong>{formatQ(reserva.saldo_q)}</strong>{reserva.anticipo_q ? ` · Anticipo: ${formatQ(reserva.anticipo_q)}` : ''}</p>
        <label htmlFor="pg-metodo">Método *</label>
        <select id="pg-metodo" value={f.metodo} required aria-invalid={inv('metodo')} aria-describedby={desc('metodo')} onChange={(e) => set({ metodo: e.target.value })}>
          <option value="">Elige el método</option>
          {METODOS_PAGO.map((m) => <option key={m.valor} value={m.valor}>{m.etiqueta}</option>)}
        </select>
        <div className="campo-fila">
          <div>
            <label htmlFor="pg-moneda">Moneda *</label>
            <select id="pg-moneda" value={moneda} disabled={!!forzada} aria-invalid={inv('moneda')} aria-describedby={desc('moneda')} onChange={(e) => set({ moneda: e.target.value })}>
              <option value="GTQ">Quetzales (GTQ)</option>
              <option value="USD">Dólares (USD)</option>
            </select>
          </div>
          <div>
            <label htmlFor="pg-monto">Monto en {moneda} *</label>
            <input id="pg-monto" inputMode="decimal" autoComplete="off" aria-invalid={inv('monto')} aria-describedby={desc('monto')} value={f.monto} onChange={(e) => set({ monto: e.target.value })} />
          </div>
        </div>
        {moneda === 'USD' && (
          <>
            <label htmlFor="pg-tc">Tipo de cambio (Q por US$1) *</label>
            <input id="pg-tc" inputMode="decimal" autoComplete="off" value={f.tipoCambio} onChange={(e) => set({ tipoCambio: e.target.value })} aria-invalid={inv('tipoCambio')} aria-describedby={errorForm?.campo === 'tipoCambio' ? 'pg-error pg-tc-ayuda' : 'pg-tc-ayuda'} />
            <p id="pg-tc-ayuda" className="hint">El equivalente en quetzales lo calcula el sistema al guardar.</p>
          </>
        )}
        <label htmlFor="pg-ref">Referencia</label>
        <input id="pg-ref" maxLength={120} autoComplete="off" value={f.referencia} onChange={(e) => set({ referencia: e.target.value })} />
        <label htmlFor="pg-fecha">Fecha de recepción *</label>
        <input id="pg-fecha" type="date" max={hoy} aria-invalid={inv('recibidoEl')} aria-describedby={desc('recibidoEl')} value={f.recibidoEl} onChange={(e) => set({ recibidoEl: e.target.value })} />

        {/* Un solo anuncio: la región es la que habla; los mensajes dentro no llevan role propio. */}
        <div aria-live="assertive" aria-atomic="true">
          {errorForm && <p id="pg-error" className="alert alert-error">{errorForm.error}</p>}
          {pideExcedente && <p className="alert alert-error">{avisoExcedente(Number.isFinite(montoQ) ? montoQ : 0, reserva.saldo_q, formatQ, moneda === 'USD')}</p>}
        </div>
        {errorMostrar && <MensajeError error={errorMostrar} />}
        <Botones cargando={a.cargando} texto={pideExcedente ? 'Confirmar excedente y registrar' : 'Registrar pago'} onCerrar={onCerrar} />
      </form>
    </Modal>
  );
}

// ---------- Reembolso ----------
export function DialogoReembolso({ reserva, onCerrar, onHecho, onDesfase }: PropsDialogo) {
  const [monto, setMonto] = useState('');
  const [metodo, setMetodo] = useState('');
  const [motivo, setMotivo] = useState('');
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const a = useAccion(async (montoQ: number) => desenvolver(await api.POST('/api/v1/panel/reservas/{id}/reembolsos', {
    params: idReserva(reserva), body: { monto_q: montoQ, metodo: metodo as (typeof METODOS_REEMBOLSO)[number]['valor'], motivo: motivo.trim() },
  })), onDesfase);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(monto.trim().replace(',', '.'));
    if (!metodo) return setErrorForm('Elige el método.');
    if (!Number.isFinite(n) || n <= 0 || Math.abs(Math.round(n * 100) / 100 - n) > 1e-9) return setErrorForm('Indica un monto mayor que cero, con máximo 2 decimales.');
    if (!motivo.trim()) return setErrorForm('El motivo es obligatorio.');
    setErrorForm(null);
    void a.ejecutar(n).then((r) => { if (r) onHecho('Reembolso registrado.'); });
  };
  return (
    <Modal titulo={`Reembolso de ${reserva.codigo}`} onCerrar={onCerrar} sucio={!!(monto || metodo || motivo)}>
      <form className="modal-form" noValidate onSubmit={enviar}>
        <p>Pagado neto: <strong>{formatQ(reserva.pagado_neto_q)}</strong>. No se puede reembolsar más que eso.</p>
        <label htmlFor="rb-monto">Monto en Q *</label>
        <input id="rb-monto" inputMode="decimal" autoComplete="off" value={monto} onChange={(e) => setMonto(e.target.value)} />
        <label htmlFor="rb-metodo">Método *</label>
        <select id="rb-metodo" value={metodo} onChange={(e) => setMetodo(e.target.value)}>
          <option value="">Elige el método</option>
          {METODOS_REEMBOLSO.map((m) => <option key={m.valor} value={m.valor}>{m.etiqueta}</option>)}
        </select>
        <label htmlFor="rb-motivo">Motivo *</label>
        <textarea id="rb-motivo" rows={2} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        <div aria-live="polite">
          {errorForm && <p className="alert alert-error" role="alert">{errorForm}</p>}
          {a.error && !esDesfase(a.error.code) ? <MensajeError error={a.error} /> : null}
        </div>
        <Botones cargando={a.cargando} texto="Registrar reembolso" onCerrar={onCerrar} />
      </form>
    </Modal>
  );
}
