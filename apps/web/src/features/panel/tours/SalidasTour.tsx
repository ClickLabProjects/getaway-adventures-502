import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../../lib/api/cliente';
import { aProblema, mensajeError, type Problema } from '../../../lib/api/errores';
import { useConsulta } from '../../../lib/api/hooks';
import { useRol } from '../../../lib/auth/SesionProvider';
import { rolTiene } from '../../../lib/auth/roles';
import { formatFecha } from '../../../lib/formato';
import { desenvolver } from '../../../lib/reserva/catalogo';
import Confirmar from '../comunes/Confirmar';
import Dinero from '../comunes/Dinero';
import MensajeError from '../comunes/MensajeError';
import { tp } from '../i18n';
import {
  alternarDia, armarPatchSalida, DIAS_ISO, hoyGT, listaHoras, sumarDias, validarGeneracion, type SalidaPanel, type TourPanel,
} from './logica';
import { TXT } from './textos';
import './tours.css';

export default function SalidasTour() {
  const { id = '' } = useParams();
  const hoy = hoyGT();
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState(sumarDias(hoy, 30));
  // Filas con cambios sin guardar: cambiar el rango las descartaría.
  const sucias = useRef(new Set<string>());
  const marcarSucia = useCallback((id: string, sucia: boolean) => { if (sucia) sucias.current.add(id); else sucias.current.delete(id); }, []);
  const confirmarRango = () => sucias.current.size === 0 || window.confirm('Hay filas con cambios sin guardar. Si cambias el rango se perderán. ¿Continuar?');

  const tour = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/tours/{id}', { params: { path: { id } }, signal })), [id]);
  const salidas = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/tours/{id}/salidas', {
    params: { path: { id }, query: { desde, hasta } }, signal,
  })), [id, desde, hasta]);

  const [filas, setFilas] = useState<SalidaPanel[]>([]);
  useEffect(() => { if (salidas.data) setFilas(salidas.data); }, [salidas.data]);

  const unidad = tour.data?.unidad_cupo === 'vehiculos' ? TXT.vehiculos : TXT.personas;

  return (
    <section aria-labelledby="salidas-titulo">
      <Link to={`/admin/tours/${id}`} className="tours-volver">{TXT.volverTour}</Link>
      <div className="admin-title">
        <div>
          <h2 id="salidas-titulo">Salidas{tour.data ? `: ${tour.data.nombre}` : ''}</h2>
          <p className="muted">Cupo en {unidad}.</p>
        </div>
      </div>

      {tour.error ? <MensajeError error={tour.error} onReintentar={tour.recargar} /> : tour.data && (
        <Generador tourId={id} tour={tour.data} hoy={hoy} onGeneradas={(d, h) => {
          // Mostrar el rango recién generado.
          if (d === desde && h === hasta) { if (confirmarRango()) salidas.recargar(); } else if (confirmarRango()) { setDesde(d); setHasta(h); }
        }} />
      )}

      <div className="tours-filtros">
        <label>Desde<input type="date" value={desde} max={hasta} onChange={(e) => { if (e.target.value && confirmarRango()) setDesde(e.target.value); }} /></label>
        <label>Hasta<input type="date" value={hasta} min={desde} onChange={(e) => { if (e.target.value && confirmarRango()) setHasta(e.target.value); }} /></label>
      </div>

      {salidas.error ? <MensajeError error={salidas.error} onReintentar={salidas.recargar} />
        : salidas.cargando && !salidas.data ? <p role="status">{tp('cargando')}</p>
        : filas.length === 0 && !salidas.cargando ? <p className="empty card">No hay salidas en este rango.</p>
        : (
          <div className="panel-tabla-scroll" aria-busy={salidas.cargando}>
            <table className="panel-tabla tours-tabla">
              <caption className="sr-only">Salidas del tour</caption>
              <thead>
                <tr>
                  <th scope="col">Fecha</th><th scope="col">Hora</th><th scope="col">Cupo</th><th scope="col">Ocupados</th>
                  <th scope="col">Activa</th><th scope="col">Precio especial</th><th scope="col"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                {filas.map((s) => (
                  <FilaSalida key={s.id} salida={s} marcarSucia={marcarSucia}
                    onGuardada={(n) => setFilas((fs) => fs.map((x) => (x.id === n.id ? { ...x, ...n } : x)))} />
                ))}
              </tbody>
            </table>
          </div>
        )}
    </section>
  );
}

function Generador({ tourId, tour, hoy, onGeneradas }: {
  tourId: string; tour: TourPanel;
  hoy: string; onGeneradas: (desde: string, hasta: string) => void;
}) {
  const [g, setG] = useState({
    desde: hoy, hasta: sumarDias(hoy, 30),
    dias: [...(tour.dias_semana ?? [])],
    horas: (tour.horas_salida ?? (tour.hora_salida ? [tour.hora_salida] : [])).join(', '),
    cupo: tour.cupo_defecto ? String(tour.cupo_defecto) : '',
  });
  const [error, setError] = useState<string | null>(null);
  const [errorApi, setErrorApi] = useState<Problema | null>(null);
  const [res, setRes] = useState<{ creadas: number; omitidas: number } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function generar(e: FormEvent) {
    e.preventDefault();
    setRes(null); setErrorApi(null);
    const v = validarGeneracion(g, hoy);
    setError(v);
    if (v) return;
    setEnviando(true);
    try {
      const r = desenvolver(await api.POST('/api/v1/panel/tours/{id}/salidas/generar', {
        params: { path: { id: tourId } },
        body: { desde: g.desde, hasta: g.hasta, dias_semana: g.dias, horas: listaHoras(g.horas), cupo: Number(g.cupo) },
      }));
      setRes(r);
      onGeneradas(g.desde, g.hasta);
    } catch (err) {
      setErrorApi(aProblema(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <details className="card editor tours-gen" style={{ padding: '8px 18px' }}>
      <summary>Generar salidas</summary>
      <form onSubmit={generar} noValidate>
        <div className="tours-gen-campos">
          <label>Desde<input type="date" min={hoy} value={g.desde} onChange={(e) => setG({ ...g, desde: e.target.value })} required /></label>
          <label>Hasta (máx. 366 días)<input type="date" min={g.desde} value={g.hasta} onChange={(e) => setG({ ...g, hasta: e.target.value })} required /></label>
          <label>Horas (HH:MM, separadas por coma)<input value={g.horas} onChange={(e) => setG({ ...g, horas: e.target.value })} placeholder="07:00, 13:00" /></label>
          <label>Cupo por salida<input type="number" min={1} max={1000} inputMode="numeric" value={g.cupo} onChange={(e) => setG({ ...g, cupo: e.target.value })} /></label>
        </div>
        <fieldset className="tours-dias">
          <legend>Días de la semana</legend>
          {DIAS_ISO.map((d) => (
            <label key={d.n} className={`dia${g.dias.includes(d.n) ? ' on' : ''}`}>
              <input type="checkbox" checked={g.dias.includes(d.n)} onChange={() => setG({ ...g, dias: alternarDia(g.dias, d.n) })} />
              <span aria-hidden="true">{d.corto}</span><span className="sr-only">{d.largo}</span>
            </label>
          ))}
        </fieldset>
        <div aria-live="polite">
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {errorApi && <MensajeError error={errorApi} />}
          {res && <div className="alert alert-ok" role="status">Se crearon {res.creadas} salidas; {res.omitidas} ya existían y se omitieron.</div>}
        </div>
        <div className="tours-barra">
          <button type="submit" className="btn" disabled={enviando} aria-busy={enviando}>{enviando ? 'Generando…' : 'Generar salidas'}</button>
        </div>
      </form>
    </details>
  );
}

function FilaSalida({ salida: s, onGuardada, marcarSucia }: { salida: SalidaPanel; onGuardada: (s: SalidaPanel) => void; marcarSucia: (id: string, sucia: boolean) => void }) {
  const rol = useRol();
  const puedePrecio = !!rol && rolTiene(rol, 'admin');
  const [cupo, setCupo] = useState(String(s.cupo));
  const [hora, setHora] = useState(s.hora.slice(0, 5));
  const [activo, setActivo] = useState(s.activo);
  const [precio, setPrecio] = useState(s.precio_q === null ? '' : String(s.precio_q));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<Problema | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [guardado, setGuardado] = useState(false);

  const patch = armarPatchSalida(s, { cupo, hora, activo, precio }, puedePrecio);
  const hayCambios = Object.keys(patch).length > 0;
  const cambiaHora = patch.hora !== undefined && s.reservas_activas > 0;
  const desactivando = patch.activo === false && s.reservas_activas > 0;
  useEffect(() => { marcarSucia(s.id, hayCambios); return () => marcarSucia(s.id, false); }, [s.id, hayCambios, marcarSucia]);

  async function enviar() {
    setGuardando(true); setError(null); setGuardado(false);
    try {
      const r = desenvolver(await api.PATCH('/api/v1/panel/salidas/{id}', { params: { path: { id: s.id } }, body: patch }));
      setConfirmar(false); setGuardado(true);
      setCupo(String(r.cupo)); setHora(r.hora.slice(0, 5)); setActivo(r.activo); setPrecio(r.precio_q === null ? '' : String(r.precio_q));
      onGuardada({ ...s, ...r });
    } catch (e) {
      setConfirmar(false); setError(aProblema(e));
    } finally {
      setGuardando(false);
    }
  }

  const textoError = error && (error.code === 'GA_CUPO_MENOR_A_OCUPADO'
    ? `El cupo no puede ser menor a los ${s.ocupados} lugares ya ocupados.`
    : mensajeError(error, 'es'));
  const etiqueta = `${formatFecha(s.fecha)} ${s.hora.slice(0, 5)}`;

  return (
    <tr className={s.activo ? '' : 'is-off'}>
      <td data-label="Fecha">{formatFecha(s.fecha, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</td>
      <td data-label="Hora"><input type="time" aria-label={`Hora de la salida del ${etiqueta}`} value={hora} onChange={(e) => setHora(e.target.value)} /></td>
      <td data-label="Cupo"><input type="number" min={1} max={1000} inputMode="numeric" aria-label={`Cupo de la salida del ${etiqueta}`} value={cupo} onChange={(e) => setCupo(e.target.value)} /></td>
      <td data-label="Ocupados">
        <Link to={`/admin/salidas/${s.id}/viajeros`} className="tours-link" aria-label={`Ver viajeros de la salida del ${etiqueta}`}>{s.ocupados} · Viajeros</Link>
      </td>
      <td data-label="Activa">
        <label className="check" style={{ margin: 0 }}>
          <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} aria-label={`Activa, salida del ${etiqueta}`} />
          <span>{activo ? 'Sí' : 'No'}</span>
        </label>
      </td>
      <td data-label="Precio especial">
        {puedePrecio
          ? <input type="text" inputMode="decimal" aria-label={`Precio especial de la salida del ${etiqueta}`} placeholder="Del tour" value={precio} onChange={(e) => setPrecio(e.target.value)} />
          : <Dinero monto={s.precio_q} />}
      </td>
      <td data-label="Acciones">
        <button type="button" className="btn btn-sm" disabled={!hayCambios || guardando} aria-busy={guardando}
          onClick={() => (desactivando || cambiaHora ? setConfirmar(true) : void enviar())}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
        <div aria-live="polite">
          {guardado && !hayCambios && <div className="small" style={{ color: '#166534' }}>Guardado</div>}
          {textoError && <div className="alert alert-error tours-err" role="alert">{textoError}</div>}
        </div>
        {confirmar && (
          <Confirmar titulo={desactivando ? 'Desactivar salida con reservas' : 'Cambiar la hora de una salida con reservas'} textoConfirmar={desactivando ? 'Desactivar' : 'Cambiar hora'} peligro={desactivando} cargando={guardando}
            onConfirmar={() => void enviar()} onCancelar={() => setConfirmar(false)}>
            <p>Esta salida tiene {s.reservas_activas} reserva{s.reservas_activas === 1 ? '' : 's'} activa{s.reservas_activas === 1 ? '' : 's'}.{' '}
              {desactivando ? 'Al desactivarla ya no aceptará nuevas reservas; las existentes no se cancelan solas.' : `La hora pasará de ${s.hora.slice(0, 5)} a ${hora}; avisa a los clientes.`}</p>
          </Confirmar>
        )}
      </td>
    </tr>
  );
}
