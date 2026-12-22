import { useRef, useState, type FormEvent } from 'react';
import { api } from '../../../lib/api/cliente';
import { useMutacion } from '../../../lib/api/hooks';
import { desenvolver } from '../../../lib/reserva/catalogo';
import MensajeError from '../comunes/MensajeError';
import Modal from '../comunes/Modal';
import { tp } from '../i18n';
import { aEntrada, aForm, FORM_VACIO, normalizarCodigo, validar, type ErroresPromo, type FormPromo, type PromoPanel } from './logica';
import { T } from './textos';

export interface TourOpcion { id: string; nombre: string }
interface Props {
  promo: PromoPanel | null;
  tours: TourOpcion[];
  toursError: boolean;
  onGuardada: () => void;
  onCerrar: () => void;
}

export default function FormularioPromo({ promo, tours, toursError, onGuardada, onCerrar }: Props) {
  const inicial = useRef<FormPromo>(promo ? aForm(promo) : FORM_VACIO).current;
  const [f, setF] = useState<FormPromo>(inicial);
  const [intento, setIntento] = useState(false);
  const errores: ErroresPromo = validar(f);
  const hay = Object.keys(errores).length > 0;
  const set = <K extends keyof FormPromo>(k: K, v: FormPromo[K]) => setF((p) => ({ ...p, [k]: v }));

  const guardar = useMutacion(async () => {
    const body = aEntrada(f);
    if (promo) desenvolver(await api.PATCH('/api/v1/panel/promociones/{id}', { params: { path: { id: promo.id } }, body }));
    else desenvolver(await api.POST('/api/v1/panel/promociones', { body }));
    return true;
  });
  const code = guardar.error?.code;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setIntento(true);
    if (hay) return;
    const r = await guardar.ejecutar();
    if (r) onGuardada();
  };
  const err = (k: keyof ErroresPromo, msg: string, id: string) => intento && errores[k]
    ? <p id={id} className="campo-error" role="alert">{msg}</p> : null;
  const inv = (k: keyof ErroresPromo) => (intento && errores[k] ? true : undefined);

  return (
    <Modal titulo={promo ? T.editarTitulo : T.crearTitulo} onCerrar={onCerrar} sucio={JSON.stringify(f) !== JSON.stringify(inicial)}>
      <form className="promo-form" onSubmit={(e) => void enviar(e)} noValidate>
        <label htmlFor="pr-titulo">{T.campos.titulo} *</label>
        <input id="pr-titulo" value={f.titulo} maxLength={120} onChange={(e) => set('titulo', e.target.value)} aria-invalid={inv('titulo')} aria-describedby={intento && errores.titulo ? 'pr-titulo-e' : undefined} />
        {err('titulo', T.errores.titulo, 'pr-titulo-e')}
        <label htmlFor="pr-titulo-en">{T.campos.tituloEn}</label>
        <input id="pr-titulo-en" value={f.titulo_en} maxLength={120} onChange={(e) => set('titulo_en', e.target.value)} />
        <label htmlFor="pr-desc">{T.campos.descripcion}</label>
        <textarea id="pr-desc" rows={2} value={f.descripcion} maxLength={2000} onChange={(e) => set('descripcion', e.target.value)} />
        <label htmlFor="pr-desc-en">{T.campos.descripcionEn}</label>
        <textarea id="pr-desc-en" rows={2} value={f.descripcion_en} maxLength={2000} onChange={(e) => set('descripcion_en', e.target.value)} />

        <div className="dos">
          <div>
            <label htmlFor="pr-codigo">{T.campos.codigo}</label>
            <input id="pr-codigo" value={f.codigo} maxLength={30} autoCapitalize="characters" autoComplete="off"
              onChange={(e) => set('codigo', normalizarCodigo(e.target.value))} aria-invalid={inv('codigo')} aria-describedby="pr-codigo-a" />
            <p id="pr-codigo-a" className={intento && errores.codigo ? 'campo-error' : 'ayuda'}>{intento && errores.codigo ? T.errores.codigo : T.campos.ayudaCodigo}</p>
          </div>
          <div>
            <label htmlFor="pr-pct">{T.campos.descuento} *</label>
            <input id="pr-pct" type="number" inputMode="decimal" min={0} max={100} step="any" value={f.descuento_pct}
              onChange={(e) => set('descuento_pct', e.target.value)} aria-invalid={inv('descuento_pct')} aria-describedby={intento && errores.descuento_pct ? 'pr-pct-e' : undefined} />
            {err('descuento_pct', T.errores.descuento, 'pr-pct-e')}
          </div>
        </div>

        <label className="check" htmlFor="pr-todos">
          <input id="pr-todos" type="checkbox" checked={f.aplica_todos} onChange={(e) => set('aplica_todos', e.target.checked)} />{T.campos.todos}
        </label>
        {!f.aplica_todos && (
          <>
            <label htmlFor="pr-tour">{T.campos.tour} *</label>
            <select id="pr-tour" value={f.tour_id} onChange={(e) => set('tour_id', e.target.value)} aria-invalid={inv('tour_id')} aria-describedby={intento && errores.tour_id ? 'pr-tour-e' : undefined}>
              <option value="">{T.campos.elegirTour}</option>
              {tours.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
            {toursError && <p className="alert alert-error" role="alert">{T.toursError}</p>}
            {err('tour_id', T.errores.tour, 'pr-tour-e')}
          </>
        )}

        <div className="dos">
          <div>
            <label htmlFor="pr-desde">{T.campos.desde}</label>
            <input id="pr-desde" type="date" value={f.desde} onChange={(e) => set('desde', e.target.value)} />
          </div>
          <div>
            <label htmlFor="pr-hasta">{T.campos.hasta}</label>
            <input id="pr-hasta" type="date" value={f.hasta} onChange={(e) => set('hasta', e.target.value)} aria-invalid={inv('hasta')} aria-describedby={intento && errores.hasta ? 'pr-hasta-e' : undefined} />
            {err('hasta', T.errores.fechas, 'pr-hasta-e')}
          </div>
        </div>

        <label htmlFor="pr-img">{T.campos.imagen}</label>
        <input id="pr-img" type="url" inputMode="url" value={f.imagen_url} onChange={(e) => set('imagen_url', e.target.value)} aria-invalid={inv('imagen_url')} aria-describedby={intento && errores.imagen_url ? 'pr-img-e' : undefined} />
        {err('imagen_url', T.errores.imagen, 'pr-img-e')}

        <label className="check" htmlFor="pr-activo">
          <input id="pr-activo" type="checkbox" checked={f.activo} onChange={(e) => set('activo', e.target.checked)} />{T.campos.activo}
        </label>

        {code === 'GA_DUPLICADO' ? <p className="alert alert-error" role="alert">{T.duplicado}</p>
          : code === 'GA_DESCUENTO_EXCEDE_TOPE' ? <p className="alert alert-error" role="alert">{T.tope}</p>
            : guardar.error ? <MensajeError error={guardar.error} /> : null}

        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={onCerrar}>{tp('cancelar')}</button>
          <button type="submit" className="btn" disabled={guardar.cargando} aria-busy={guardar.cargando}>{guardar.cargando ? T.guardando : T.guardar}</button>
        </div>
      </form>
    </Modal>
  );
}
