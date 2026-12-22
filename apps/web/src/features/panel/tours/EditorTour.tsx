import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../../lib/api/cliente';
import { aProblema, mensajeError, type Problema } from '../../../lib/api/errores';
import { useConsulta } from '../../../lib/api/hooks';
import { useRol } from '../../../lib/auth/SesionProvider';
import { rolTiene } from '../../../lib/auth/roles';
import { asset } from '../../../lib/sitio';
import { desenvolver } from '../../../lib/reserva/catalogo';
import Confirmar from '../comunes/Confirmar';
import MensajeError from '../comunes/MensajeError';
import { useAvisoSinGuardar } from '../comunes/useAvisoSinGuardar';
import { tp } from '../i18n';
import {
  aFormulario, armarPatch, camposEnVacios, DIAS_ISO, alternarDia, esUrlHttps, formularioACampos, formularioVacio, validarFormulario,
  type CrearTour, type FormTour, type ModoCierre, type TourPanel,
} from './logica';
import { subirImagenTour } from './subida';
import { TXT } from './textos';
import './tours.css';

type Texto = Exclude<{ [K in keyof FormTour]: FormTour[K] extends string ? K : never }[keyof FormTour], 'unidad_cupo' | 'modoCierre'>;

function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: ReactNode }) {
  return <label>{etiqueta}{children}{ayuda ? <span className="tours-ayuda">{ayuda}</span> : null}</label>;
}

export default function EditorTour() {
  const { id } = useParams();
  const nuevo = !id || id === 'nuevo';
  const rol = useRol();
  const puedeEditar = !!rol && rolTiene(rol, 'admin');
  const nav = useNavigate();

  const consulta = useConsulta<TourPanel | null>(async (signal) => {
    if (nuevo) return null;
    return desenvolver(await api.GET('/api/v1/panel/tours/{id}', { params: { path: { id: id! } }, signal }));
  }, [id]);

  const [tour, setTour] = useState<TourPanel | null>(null);
  const [f, setF] = useState<FormTour>(formularioVacio);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [errorApi, setErrorApi] = useState<Problema | null>(null);
  const [ok, setOk] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [errorImg, setErrorImg] = useState<string | null>(null);
  const [urlPortada, setUrlPortada] = useState('');
  const [urlGaleria, setUrlGaleria] = useState('');
  const idMsg = useId();
  const refMsg = useRef<HTMLDivElement>(null);
  const [confirmarBaja, setConfirmarBaja] = useState(false);

  // Al llegar datos (carga o recarga) se reinicia el formulario.
  useEffect(() => {
    if (consulta.data) { setTour(consulta.data); setF(aFormulario(consulta.data)); }
    if (nuevo) { setTour(null); setF(formularioVacio()); }
    setErrorApi(null); setOk(false); setErrorForm(null);
  }, [consulta.data, nuevo]);

  const set = <K extends keyof FormTour>(k: K, v: FormTour[K]) => { setF((p) => ({ ...p, [k]: v })); setOk(false); };
  const txt = (k: Texto) => ({ value: f[k], onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value as never) });

  const conflicto = errorApi?.code === 'GA_CONFLICTO_VERSION';
  const patch = tour ? armarPatch(tour, f) : {};
  const hayCambios = nuevo || Object.keys(patch).length > 0;
  const sucio = nuevo ? JSON.stringify(f) !== JSON.stringify(formularioVacio()) : Object.keys(patch).length > 0;
  useAvisoSinGuardar(sucio);
  const enVacios = camposEnVacios(f);
  // Al fallar, el foco va al mensaje para que se lea y se vea.
  useEffect(() => { if (errorForm || errorApi) refMsg.current?.focus(); }, [errorForm, errorApi]);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setOk(false); setErrorApi(null);
    const v = validarFormulario(f, nuevo, tour);
    setErrorForm(v);
    if (v) return;
    if (!nuevo && tour?.activo && !f.activo) { setConfirmarBaja(true); return; }
    await enviar();
  }

  async function enviar() {
    setConfirmarBaja(false);
    setGuardando(true);
    try {
      if (nuevo) {
        const cuerpo: CrearTour = { slug: f.slug, ...formularioACampos(f) };
        const creado = desenvolver(await api.POST('/api/v1/panel/tours', { body: cuerpo }));
        nav(`/admin/tours/${creado.id}`, { replace: true });
      } else if (tour) {
        const r = desenvolver(await api.PATCH('/api/v1/panel/tours/{id}', {
          params: { path: { id: tour.id }, header: { 'If-Match': tour.actualizado_en } },
          body: patch,
        }));
        setTour(r); setF(aFormulario(r)); setOk(true);
      }
    } catch (err) {
      setErrorApi(aProblema(err));
    } finally {
      setGuardando(false);
    }
  }

  async function subir(archivos: FileList | null, destino: 'portada' | 'galeria') {
    if (!archivos?.length) return;
    setErrorImg(null); setSubiendo(true);
    try {
      const urls: string[] = [];
      for (const a of Array.from(archivos)) urls.push(await subirImagenTour(a));
      if (destino === 'portada') set('imagen_url', urls[0]);
      else setF((p) => ({ ...p, galeria: [...p.galeria, ...urls] }));
    } catch (err) {
      const p = aProblema(err);
      setErrorImg(p.status === 503
        ? 'El almacenamiento de imágenes no está disponible ahora. Puedes pegar una URL https de la imagen mientras tanto.'
        : (p.code === 'GA_PETICION_INVALIDA' && p.title ? p.title : mensajeError(p, 'es')));
    } finally {
      setSubiendo(false);
    }
  }

  function agregarUrl(valor: string, destino: 'portada' | 'galeria') {
    const u = valor.trim();
    if (!esUrlHttps(u)) { setErrorImg('La URL debe empezar con https://'); return false; }
    setErrorImg(null);
    if (destino === 'portada') set('imagen_url', u); else setF((p) => ({ ...p, galeria: [...p.galeria, u] }));
    return true;
  }

  if (consulta.error) return <MensajeError error={consulta.error} onReintentar={consulta.recargar} />;
  if (!nuevo && (consulta.cargando || !tour)) return <p role="status">{tp('cargando')}</p>;

  const titulo = nuevo ? TXT.nuevo : (tour?.nombre ?? '');

  return (
    <section aria-labelledby="editor-titulo">
      <Link to="/admin/tours" className="tours-volver">{TXT.volverTours}</Link>
      <div className="admin-title">
        <div>
          <h2 id="editor-titulo">{titulo}</h2>
          {!nuevo && tour && <p className="muted">/{tour.slug}</p>}
        </div>
        {!nuevo && tour && <Link to={`/admin/tours/${tour.id}/salidas`} className="tours-link">{TXT.salidas}</Link>}
      </div>

      {!puedeEditar && <p className="alert alert-aviso" role="status">Solo lectura: editar tours requiere rol de administrador.</p>}

      <form className="card editor tours-form" onSubmit={guardar} noValidate aria-describedby={idMsg}>
        <fieldset disabled={!puedeEditar || guardando}>
          <h3>Contenido</h3>
          <div className="editor-grid">
            {nuevo && (
              <div className="span-2">
                <Campo etiqueta="Identificador (slug)" ayuda="Minúsculas, números y guiones. No se puede cambiar después.">
                  <input {...txt('slug')} autoComplete="off" required />
                </Campo>
              </div>
            )}
            <Campo etiqueta="Nombre (ES)"><input {...txt('nombre')} required maxLength={200} /></Campo>
            <Campo etiqueta="Nombre (EN)"><input {...txt('nombre_en')} maxLength={200} /></Campo>
            <Campo etiqueta="Destino (ES)"><input {...txt('destino')} required maxLength={200} /></Campo>
            <Campo etiqueta="Destino (EN)"><input {...txt('destino_en')} maxLength={200} /></Campo>
            <Campo etiqueta="Descripción (ES)"><textarea {...txt('descripcion')} maxLength={5000} /></Campo>
            <Campo etiqueta="Descripción (EN)"><textarea {...txt('descripcion_en')} maxLength={5000} /></Campo>
            <Campo etiqueta="Duración (ES)"><input {...txt('duracion')} required={nuevo} maxLength={100} /></Campo>
            <Campo etiqueta="Duración (EN)"><input {...txt('duracion_en')} maxLength={100} /></Campo>
            <Campo etiqueta="Punto de salida (ES)"><input {...txt('punto_salida')} required={nuevo} maxLength={200} /></Campo>
            <Campo etiqueta="Punto de salida (EN)"><input {...txt('punto_salida_en')} maxLength={200} /></Campo>
            <Campo etiqueta="Horario (ES)"><input {...txt('horario')} maxLength={200} /></Campo>
            <Campo etiqueta="Horario (EN)"><input {...txt('horario_en')} maxLength={200} /></Campo>
            <Campo etiqueta="Incluye (ES)" ayuda="Un elemento por línea."><textarea {...txt('incluye')} /></Campo>
            <Campo etiqueta="Incluye (EN)" ayuda="Un elemento por línea."><textarea {...txt('incluye_en')} /></Campo>
            <Campo etiqueta="Latitud"><input {...txt('lat')} inputMode="decimal" /></Campo>
            <Campo etiqueta="Longitud"><input {...txt('lng')} inputMode="decimal" /></Campo>
          </div>

          <h3>Precio y reservas</h3>
          <div className="editor-grid">
            <Campo etiqueta="Precio (Q)"><input {...txt('precio_q')} inputMode="decimal" required /></Campo>
            <Campo etiqueta="Unidad de cupo">
              <select value={f.unidad_cupo} onChange={(e) => set('unidad_cupo', e.target.value as FormTour['unidad_cupo'])}>
                <option value="personas">Personas</option>
                <option value="vehiculos">Vehículos (ATV)</option>
              </select>
            </Campo>
            {f.unidad_cupo === 'vehiculos' && (
              <Campo etiqueta="Precio por acompañante (Q)" ayuda="Vacío = el tour no admite acompañantes.">
                <input {...txt('precio_acompanante_q')} inputMode="decimal" />
              </Campo>
            )}
            <Campo etiqueta="Máximo de personas por reserva web" ayuda="Vacío = usa el máximo global.">
              <input {...txt('max_personas_web')} type="number" min={1} max={30} inputMode="numeric" />
            </Campo>
            <Campo etiqueta="Porcentaje de anticipo (%)" ayuda="Vacío = usa el global. 0 = sin anticipo.">
              <input {...txt('pct_anticipo')} type="number" min={0} max={100} inputMode="decimal" />
            </Campo>
            <Campo etiqueta="Orden en el catálogo"><input {...txt('orden')} type="number" inputMode="numeric" /></Campo>
          </div>

          <h3>Salidas y cierre de ventas</h3>
          <div className="editor-grid">
            <Campo etiqueta="Hora de salida (HH:MM)" ayuda="Hora por defecto del tour, hora de Guatemala.">
              <input {...txt('hora_salida')} type="time" />
            </Campo>
            <Campo etiqueta="Cupo por defecto"><input {...txt('cupo_defecto')} type="number" min={1} max={1000} inputMode="numeric" /></Campo>
            <Campo etiqueta="Horas de salida por defecto" ayuda="Separadas por coma, HH:MM. Se usan al generar salidas.">
              <input {...txt('horas_salida')} placeholder="07:00, 13:00" />
            </Campo>
            <fieldset className="tours-dias" style={{ alignSelf: 'start' }}>
              <legend>Días de la semana por defecto</legend>
              {DIAS_ISO.map((d) => (
                <label key={d.n} className={`dia${f.dias_semana.includes(d.n) ? ' on' : ''}`}>
                  <input type="checkbox" checked={f.dias_semana.includes(d.n)} onChange={() => set('dias_semana', alternarDia(f.dias_semana, d.n))} />
                  <span aria-hidden="true">{d.corto}</span><span className="sr-only">{d.largo}</span>
                </label>
              ))}
            </fieldset>
            <fieldset className="tours-radios span-2">
              <legend>Cierre de ventas web</legend>
              {([['ninguno', 'Regla global'], ['dia_anterior', 'Hora fija del día anterior'], ['horas', 'Horas antes de la salida']] as [ModoCierre, string][]).map(([v, et]) => (
                <label key={v}><input type="radio" name="modoCierre" value={v} checked={f.modoCierre === v} onChange={() => set('modoCierre', v)} />{et}</label>
              ))}
            </fieldset>
            {f.modoCierre === 'dia_anterior' && (
              <Campo etiqueta="Hora de cierre del día anterior"><input {...txt('cierre_hora_dia_anterior')} type="time" /></Campo>
            )}
            {f.modoCierre === 'horas' && (
              <Campo etiqueta="Horas de corte" ayuda="0 a 168 horas antes de la salida.">
                <input {...txt('horas_corte')} type="number" min={0} max={168} inputMode="numeric" />
              </Campo>
            )}
          </div>

          <h3>Imágenes</h3>
          <div className="tours-fotos">
            <div className="tours-portada">
              <strong>Portada</strong>
              {f.imagen_url
                ? <img src={asset(f.imagen_url)} alt={`Portada de ${f.nombre || 'el tour'}`} />
                : <p className="muted small">Sin portada.</p>}
              <div className="tours-foto-url">
                <label className="tours-subir">
                  {subiendo ? 'Subiendo…' : 'Subir imagen'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" disabled={subiendo || !puedeEditar}
                    onChange={(e) => { void subir(e.target.files, 'portada'); e.target.value = ''; }} />
                </label>
                {f.imagen_url && <button type="button" className="btn btn-ghost btn-sm tours-btn" onClick={() => set('imagen_url', '')}>Quitar</button>}
              </div>
              <div className="tours-foto-url">
                <label>URL https de la portada
                  <input type="url" value={urlPortada} onChange={(e) => setUrlPortada(e.target.value)} placeholder="https://…" />
                </label>
                <button type="button" className="btn btn-ghost btn-sm tours-btn" onClick={() => { if (agregarUrl(urlPortada, 'portada')) setUrlPortada(''); }}>Usar URL</button>
              </div>
            </div>
            <div>
              <strong>Galería ({f.galeria.length}/30)</strong>
              {f.galeria.length > 0 && (
                <ul className="tours-galeria">
                  {f.galeria.map((u, i) => (
                    <li key={`${u}-${i}`}>
                      <img src={asset(u)} alt={`Foto ${i + 1} de la galería`} />
                      <button type="button" aria-label={`Quitar foto ${i + 1}`} onClick={() => set('galeria', f.galeria.filter((_, j) => j !== i))}>×</button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="tours-foto-url" style={{ marginTop: 12 }}>
                <label className="tours-subir">
                  {subiendo ? 'Subiendo…' : 'Subir imágenes'}
                  <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={subiendo || !puedeEditar || f.galeria.length >= 30}
                    onChange={(e) => { void subir(e.target.files, 'galeria'); e.target.value = ''; }} />
                </label>
              </div>
              <div className="tours-foto-url">
                <label>URL https de una foto
                  <input type="url" value={urlGaleria} onChange={(e) => setUrlGaleria(e.target.value)} placeholder="https://…" />
                </label>
                <button type="button" className="btn btn-ghost btn-sm tours-btn" onClick={() => { if (agregarUrl(urlGaleria, 'galeria')) setUrlGaleria(''); }}>Agregar URL</button>
              </div>
            </div>
          </div>
          <p className="small muted">JPG, PNG o WebP, máximo 5 MB.</p>
          {errorImg && <div className="alert alert-error" role="alert">{errorImg}</div>}

          <h3>Estado</h3>
          <label className="check">
            <input type="checkbox" checked={f.activo} onChange={(e) => set('activo', e.target.checked)} />
            Activo (visible y reservable en el sitio)
          </label>
          <p className="small muted">Los tours no se borran: para darlo de baja, desmarca “Activo”.</p>
        </fieldset>

        {enVacios.length > 0 && (
          <p className="small muted" role="note">Falta la versión en inglés de: {enVacios.join(', ')}. El sitio mostrará el español en esos campos.</p>
        )}
        <div id={idMsg} ref={refMsg} tabIndex={-1} aria-live="polite">
          {errorForm && <div className="alert alert-error" role="alert">{errorForm}</div>}
          {ok && <div className="alert alert-ok" role="status">Cambios guardados.</div>}
          {conflicto && (
            <div className="alert alert-error tours-aviso" role="alert">
              <span>Otra persona editó este tour mientras lo tenías abierto. Recarga para ver sus cambios (se perderán los tuyos sin guardar).</span>
              <button type="button" className="btn btn-sm" onClick={consulta.recargar}>Recargar tour</button>
            </div>
          )}
          {errorApi && !conflicto && <MensajeError error={errorApi} />}
        </div>

        {puedeEditar && (
          <div className="tours-barra">
            <button type="submit" className="btn" disabled={guardando || subiendo || !hayCambios} aria-busy={guardando}>
              {guardando ? 'Guardando…' : nuevo ? 'Crear tour' : 'Guardar cambios'}
            </button>
            {!nuevo && !hayCambios && <span className="small muted">Sin cambios.</span>}
          </div>
        )}
      </form>
      {confirmarBaja && (
        <Confirmar titulo="Desactivar tour" textoConfirmar="Desactivar y guardar" peligro cargando={guardando}
          onConfirmar={() => void enviar()} onCancelar={() => setConfirmarBaja(false)}>
          <p>«{tour?.nombre}» dejará de verse y de poder reservarse en el sitio. Las reservas existentes no cambian.</p>
        </Confirmar>
      )}
    </section>
  );
}
