import { useState, type FormEvent, type ReactNode } from 'react';
import { tp } from '../i18n';
import MensajeError from './MensajeError';
import Modal from './Modal';

export interface OpcionMotivo { valor: string; etiqueta: string }

interface Props {
  titulo: string;
  motivos: OpcionMotivo[];
  /** Motivos que exigen nota (p. ej. 'otro'). */
  notaObligatoriaPara?: string[];
  textoConfirmar?: string;
  /** Acción destructiva: el botón de confirmar va en rojo. */
  peligro?: boolean;
  /** Resumen de lo que se va a afectar, antes del formulario. */
  resumen?: ReactNode;
  cargando?: boolean;
  error?: unknown;
  onConfirmar: (r: { motivo: string; nota?: string }) => void;
  onCancelar: () => void;
}

export default function DialogoMotivo({ titulo, motivos, notaObligatoriaPara = [], textoConfirmar, peligro, resumen, cargando, error, onConfirmar, onCancelar }: Props) {
  const [motivo, setMotivo] = useState('');
  const [nota, setNota] = useState('');
  const [intento, setIntento] = useState(false);
  const exigeNota = notaObligatoriaPara.includes(motivo);
  const faltaNota = exigeNota && !nota.trim();

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    setIntento(true);
    if (!motivo || faltaNota) return;
    onConfirmar({ motivo, nota: nota.trim() || undefined });
  };

  return (
    <Modal titulo={titulo} onCerrar={onCancelar} sucio={!!motivo || !!nota}>
      {resumen}
      <form onSubmit={enviar} noValidate>
        <label htmlFor="dm-motivo">{tp('motivo')}</label>
        <select id="dm-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-invalid={intento && !motivo} required>
          <option value="">{tp('elegirMotivo')}</option>
          {motivos.map((m) => <option key={m.valor} value={m.valor}>{m.etiqueta}</option>)}
        </select>
        <label htmlFor="dm-nota">{tp('nota')}{exigeNota ? ' *' : ''}</label>
        <textarea id="dm-nota" rows={3} value={nota} onChange={(e) => setNota(e.target.value)} aria-invalid={intento && faltaNota} aria-describedby={intento && faltaNota ? 'dm-nota-err' : undefined} />
        {intento && faltaNota && <p id="dm-nota-err" className="alert alert-error" role="alert">{tp('notaObligatoria')}</p>}
        {error ? <MensajeError error={error} /> : null}
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancelar}>Volver</button>
          <button type="submit" className={peligro ? 'btn btn-peligro' : 'btn'} disabled={cargando} aria-busy={cargando}>{textoConfirmar ?? tp('confirmar')}</button>
        </div>
      </form>
    </Modal>
  );
}
